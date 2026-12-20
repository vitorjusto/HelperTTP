"""
Watch.py - observa o tráfego e repassa cada requisição/resposta ao Electron.

Cada evento é uma linha no stdout:  @@MOCKXY@@{json}
O main.ts lê essas linhas, tira o prefixo e manda o JSON para a tela.
Tudo sai em ASCII puro (ensure_ascii) para não depender da codificação do
console (no Windows, o stdout em pipe costuma ser cp1252).

Eventos:
  request  -> {"type","id","flow":{method,url,host,path,headers,body,...}}
  response -> {"type","id","res":{status,reason,headers,body},"duration"}
  error    -> {"type","id","error"}
"""
import base64
import codecs
import json
import ntpath
import sys

from mitmproxy import ctx, http

PREFIX = "@@MOCKXY@@"
MAX_BODY = 512 * 1024   # corpos maiores são cortados (a tela avisa)
MAX_IMAGE = 512 * 1024  # imagens maiores não vão como preview

TEXTUAL = ("json", "xml", "text", "javascript", "html", "svg", "x-www-form-urlencoded")


def emit(payload: dict) -> None:
    line = json.dumps(payload, ensure_ascii=True, separators=(",", ":"))
    sys.stdout.write(PREFIX + line + "\n")
    sys.stdout.flush()


def body_info(msg) -> dict:
    """Resumo do corpo: tamanho, texto (se der), preview de imagem ou 'binary'."""
    try:
        content = msg.get_content(strict=False)  # já descomprime gzip/br/etc.
    except Exception:
        content = msg.raw_content
    content = content or b""

    size = len(content)
    info = {"size": size, "truncated": size > MAX_BODY}
    if size == 0:
        return info

    ctype = (msg.headers.get("content-type") or "").lower()

    if ctype.startswith("image/") and size <= MAX_IMAGE:
        info["image"] = base64.b64encode(content).decode("ascii")
        return info

    chunk = content[:MAX_BODY]
    try:
        # o decoder incremental tolera um caractere UTF-8 cortado no fim do pedaço
        info["text"] = codecs.getincrementaldecoder("utf-8")().decode(chunk, final=False)
    except UnicodeDecodeError:
        if any(t in ctype for t in TEXTUAL):
            info["text"] = chunk.decode("utf-8", "replace")
        else:
            info["binary"] = True
    return info


def process_of(flow: http.HTTPFlow):
    """
    Nome e PID do aplicativo que abriu a conexão.

    No modo local, o redirecionador do mitmproxy guarda essas informações no stream
    da conexão do cliente (get_extra_info "process_name"/"pid"), mas não as copia para
    o fluxo. Aqui buscamos pelo handler da conexão no addon "proxyserver".
    Qualquer falha devolve (None, None): o Watch só mostra "desconhecido".
    """
    try:
        server = ctx.master.addons.get("proxyserver")
        handler = server.connections.get(flow.client_conn.id)
        stream = handler.transports[handler.client].writer
        name = stream.get_extra_info("process_name", None)
        pid = stream.get_extra_info("pid", None)
        if name:
            name = ntpath.basename(str(name))  # caminho completo -> só o executável
        return name, pid
    except Exception:
        return None, None


def request(flow: http.HTTPFlow) -> None:
    req = flow.request
    app, pid = process_of(flow)
    emit({
        "type": "request",
        "id": flow.id,
        "flow": {
            "method": req.method,
            "url": req.pretty_url,
            "scheme": req.scheme,
            "host": req.pretty_host,
            "path": req.path,
            "httpVersion": req.http_version,
            "started": req.timestamp_start,
            "headers": list(req.headers.items(multi=True)),
            "body": body_info(req),
            "app": app,
            "pid": pid,
        },
    })


def response(flow: http.HTTPFlow) -> None:
    res = flow.response
    duration = None
    if res.timestamp_end and flow.request.timestamp_start:
        duration = round((res.timestamp_end - flow.request.timestamp_start) * 1000)
    emit({
        "type": "response",
        "id": flow.id,
        "duration": duration,
        "res": {
            "status": res.status_code,
            "reason": res.reason,
            "httpVersion": res.http_version,
            "headers": list(res.headers.items(multi=True)),
            "body": body_info(res),
        },
    })


def error(flow: http.HTTPFlow) -> None:
    emit({
        "type": "error",
        "id": flow.id,
        "error": flow.error.msg if flow.error else "erro desconhecido",
    })
