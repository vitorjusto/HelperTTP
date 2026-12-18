import os
import json
from mitmproxy import http, ctx

JSON_PATH = os.environ.get("MOCKXY_JSON")
if not JSON_PATH:
    raise RuntimeError("Variável MOCKXY_JSON não definida.")

_rules = []
_mtime = 0


# ---------------------------------------------------------------
# Normalização
# ---------------------------------------------------------------
def norm_url(url: str) -> str:
    return url.rstrip("/")


def norm_body(body):
    """Compara JSON de forma estrutural (ignora espaços e ordem das chaves)."""
    if body is None:
        return None
    if not isinstance(body, str):
        return json.dumps(body, sort_keys=True, separators=(",", ":"))
    try:
        return json.dumps(json.loads(body), sort_keys=True, separators=(",", ":"))
    except ValueError:
        return body.strip()


def norm_headers(headers):
    if headers is None:
        return None
    return tuple(sorted((h["key"].lower(), str(h["value"])) for h in headers))


def signature(rule):
    """Duas regras com a mesma assinatura são conflitantes."""
    return (
        (rule.get("Method") or "").upper(),
        norm_url(rule.get("Url") or ""),
        norm_headers(rule.get("Headers")),
        norm_body(rule.get("Body")),
    )


def specificity(rule):
    """Quanto mais condições (headers/body), mais específica a regra."""
    return (rule.get("Headers") is not None) + (rule.get("Body") is not None)


# ---------------------------------------------------------------
# Carregamento (recarrega sozinho quando o arquivo muda)
# ---------------------------------------------------------------
def get_rules():
    global _rules, _mtime
    try:
        mtime = os.path.getmtime(JSON_PATH)
        if mtime == _mtime:
            return _rules

        with open(JSON_PATH, encoding="utf-8-sig") as f:
            raw = json.load(f)

        seen = set()
        valid = []
        for i, rule in enumerate(raw, start=1):
            sig = signature(rule)
            if sig in seen:
                ctx.log.warn(f"Mockxy: regra #{i} conflita com uma anterior e foi descartada")
                continue
            seen.add(sig)
            valid.append(rule)

        # mais específicas primeiro; sort é estável, então empate = ordem do arquivo
        valid.sort(key=specificity, reverse=True)

        _rules, _mtime = valid, mtime
        ctx.log.info(f"Mockxy: {len(valid)} regras carregadas")
    except Exception as e:
        ctx.log.error(f"Mockxy: erro lendo JSON: {e}")
    return _rules


# ---------------------------------------------------------------
# Correspondência
# ---------------------------------------------------------------
def url_matches(rule_url: str, flow: http.HTTPFlow) -> bool:
    full = flow.request.pretty_url
    # se a regra não tem query string, ignora a query da requisição
    candidate = full if "?" in rule_url else full.split("?", 1)[0]
    return norm_url(candidate) == norm_url(rule_url)


def headers_match(rule_headers, flow: http.HTTPFlow) -> bool:
    if rule_headers is None:  # null = qualquer
        return True
    for h in rule_headers:
        value = flow.request.headers.get(h["key"])  # case-insensitive
        if value is None or value != str(h["value"]):
            return False
    return True


def body_matches(rule_body, flow: http.HTTPFlow) -> bool:
    if rule_body is None:  # null = qualquer
        return True
    req_body = flow.request.get_text(strict=False) or ""
    return norm_body(req_body) == norm_body(rule_body)


def rule_matches(rule, flow: http.HTTPFlow) -> bool:
    return (
        (rule.get("Method") or "").upper() == flow.request.method.upper()
        and url_matches(rule.get("Url") or "", flow)
        and headers_match(rule.get("Headers"), flow)
        and body_matches(rule.get("Body"), flow)
    )


# ---------------------------------------------------------------
# Hook do mitmproxy
# ---------------------------------------------------------------
def request(flow: http.HTTPFlow):
    for rule in get_rules():
        if not rule_matches(rule, flow):
            continue

        # "Sem internet": derruba a conexão, sem resposta nenhuma (o cliente vê a
        # conexão falhar, como se estivesse offline), em vez de devolver o mock
        if rule.get("Offline"):
            flow.kill()
            ctx.log.info(f"Mockxy: {flow.request.method} {flow.request.pretty_url} -> sem internet")
            return

        # aceita "ResponseBody" e também "ResponseBoby" (grafia antiga)
        body = rule.get("ResponseBody", rule.get("ResponseBoby", ""))
        status = int(rule.get("ResponseStatus", 200))

        if isinstance(body, (dict, list)):
            content, ctype = json.dumps(body), "application/json"
        else:
            content = "" if body is None else str(body)
            # a resposta vem de um campo de texto: se for JSON válido, serve como JSON
            try:
                json.loads(content)
                ctype = "application/json; charset=utf-8"
            except ValueError:
                ctype = "text/plain; charset=utf-8"

        flow.response = http.Response.make(status, content, {"Content-Type": ctype})
        ctx.log.info(f"Mockxy: {flow.request.method} {flow.request.pretty_url} -> {status}")
        return  # a requisição nem chega ao servidor real
