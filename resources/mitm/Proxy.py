import os
import re
import json
from mitmproxy import http, ctx
from Scripts import has_call, resolve

JSON_PATH = os.environ.get("MOCKXY_JSON")
if not JSON_PATH:
    raise RuntimeError("Variável MOCKXY_JSON não definida.")

_rules = []
_scripts = {}
_mtime = 0

MATCH_FIELDS = ("Method", "Url", "Headers", "Body")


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
    regex = bool(rule.get("Regex"))
    method = rule.get("Method") or ""
    return (
        regex,
        method if regex else method.upper(),
        rule.get("Url") or "" if regex else norm_url(rule.get("Url") or ""),
        norm_headers(rule.get("Headers")),
        rule.get("Body") if regex else norm_body(rule.get("Body")),
    )


def specificity(rule):
    """Quanto mais condições (headers/body), mais específica a regra."""
    return (rule.get("Headers") is not None) + (rule.get("Body") is not None)


# ---------------------------------------------------------------
# Carregamento (recarrega sozinho quando o arquivo muda)
# ---------------------------------------------------------------
def get_rules():
    global _rules, _scripts, _mtime
    try:
        mtime = os.path.getmtime(JSON_PATH)
        if mtime == _mtime:
            return _rules

        with open(JSON_PATH, encoding="utf-8-sig") as f:
            raw = json.load(f)

        scripts = {}
        for script in raw["scripts"]:
            if script["name"] in scripts:
                ctx.log.warn(f"HelperTTP: script '{script['name']}' repetido, vale o primeiro")
                continue
            scripts[script["name"]] = script["code"]

        seen = set()
        valid = []
        for i, rule in enumerate(raw["rules"], start=1):
            sig = signature(rule)
            if sig in seen:
                ctx.log.warn(f"HelperTTP: regra #{i} conflita com uma anterior e foi descartada")
                continue
            rule["_dynamic"] = any(has_call(rule.get(k)) for k in MATCH_FIELDS)
            if rule.get("Regex") and not rule["_dynamic"]:
                try:
                    compile_rule(rule)
                except re.error as e:
                    ctx.log.warn(f"HelperTTP: regra #{i} descartada, regex inválida: {e}")
                    continue
            seen.add(sig)
            valid.append(rule)

        # mais específicas primeiro; sort é estável, então empate = ordem do arquivo
        valid.sort(key=specificity, reverse=True)

        _rules, _scripts, _mtime = valid, scripts, mtime
        ctx.log.info(f"HelperTTP: {len(valid)} regras carregadas")
    except Exception as e:
        ctx.log.error(f"HelperTTP: erro lendo JSON: {e}")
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


def compile_rule(rule):
    """Pré-compila os padrões de uma regra com Regex=true (levanta re.error se inválido)."""
    headers, body = rule.get("Headers"), rule.get("Body")
    method = rule.get("Method") or ""
    rule["_re"] = {
        "method": re.compile(method, re.IGNORECASE) if method else None,  # vazio = qualquer
        "url": re.compile(rule.get("Url") or ""),
        "headers": None if headers is None else [
            (re.compile(h["key"], re.IGNORECASE), re.compile(str(h["value"]))) for h in headers
        ],
        "body": None if body is None else re.compile(body, re.DOTALL),
    }


def regex_matches(rule, flow: http.HTTPFlow) -> bool:
    """
    Método e nome do header: casam por inteiro, sem diferenciar maiúsculas.
    URL, valor do header e body: casam se o padrão aparecer em qualquer ponto
    (use ^ e $ para exigir o texto todo).
    """
    rx, req = rule["_re"], flow.request
    if rx["method"] and not rx["method"].fullmatch(req.method):
        return False
    if not rx["url"].search(req.pretty_url):  # URL completa, com query string
        return False
    if rx["headers"] is not None:
        sent = req.headers.items(multi=True)
        for key_rx, value_rx in rx["headers"]:
            if not any(key_rx.fullmatch(k) and value_rx.search(v) for k, v in sent):
                return False
    if rx["body"] is not None and not rx["body"].search(req.get_text(strict=False) or ""):
        return False
    return True


def rule_matches(rule, flow: http.HTTPFlow) -> bool:
    if rule.get("_dynamic"):
        rule = {**rule, **{k: resolve(rule.get(k), _scripts) for k in MATCH_FIELDS}}
        if rule.get("Regex"):
            try:
                compile_rule(rule)
            except re.error as e:
                ctx.log.warn(f"HelperTTP: regex inválida após executar o script: {e}")
                return False

    if rule.get("Regex"):
        return regex_matches(rule, flow)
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
            ctx.log.info(f"HelperTTP: {flow.request.method} {flow.request.pretty_url} -> sem internet")
            return

        # aceita "ResponseBody" e também "ResponseBoby" (grafia antiga)
        body = rule.get("ResponseBody", rule.get("ResponseBoby", ""))
        body = resolve(body, _scripts)
        try:
            status = int(resolve(rule.get("ResponseStatus", 200), _scripts))
        except ValueError:
            ctx.log.warn("HelperTTP: status inválido, usando 200")
            status = 200

        if isinstance(body, (dict, list)):
            content, ctype = json.dumps(body), "application/json"
        else:
            content = "" if body is None else str(body)
            # a resposta vem de um campo de texto: se for JSON válido, serve como JSON
            try:
                json.loads(content)
                ctype = "application/json; charset=utf-8"
            except ValueError:
                inicio = content.lstrip().lower()
                if inicio.startswith("<?xml"):
                    ctype = "text/xml; charset=utf-8"
                elif inicio.startswith("<"):
                    ctype = "text/html; charset=utf-8"
                else:
                    ctype = "text/plain; charset=utf-8"

        flow.response = http.Response.make(status, content, {"Content-Type": ctype})
        for h in rule.get("ResponseHeaders") or []:
            flow.response.headers[h["key"]] = str(resolve(h["value"], _scripts))
        ctx.log.info(f"HelperTTP: {flow.request.method} {flow.request.pretty_url} -> {status}")
        return  # a requisição nem chega ao servidor real
