"""
Block.py - firewall: derruba TODA a conexão dos aplicativos capturados.

O Electron sobe este script com `--mode local:app1,app2`, então só os apps
escolhidos passam por aqui; o resto da máquina não é afetado.

Cada bloqueio vira uma linha no stdout (@@MOCKXY@@{json}) para a tela mostrar
o que foi barrado:  {"type":"blocked","kind":"tcp|udp|dns|http","target":"host:porta"}
"""
import json
import sys

from mitmproxy import dns, http, tcp, udp
from mitmproxy.dns import response_codes
from mitmproxy.proxy.server_hooks import ServerConnectionHookData

PREFIX = "@@MOCKXY@@"
REASON = "Bloqueado pelo HelperTTP"


def emit(kind: str, target: str) -> None:
    line = json.dumps({"type": "blocked", "kind": kind, "target": target}, ensure_ascii=True)
    sys.stdout.write(PREFIX + line + "\n")
    sys.stdout.flush()


# Qualquer conexão nova (TCP, TLS/HTTPS, QUIC...) é abortada antes de sair da máquina.
def server_connect(data: ServerConnectionHookData) -> None:
    data.server.error = REASON
    addr = data.server.address
    emit("tcp" if data.server.transport_protocol == "tcp" else "udp",
         f"{addr[0]}:{addr[1]}" if addr else "?")


# HTTP em claro: derruba sem responder nada (sem isso o cliente receberia um "502").
def request(flow: http.HTTPFlow) -> None:
    flow.kill()
    emit("http", f"{flow.request.method} {flow.request.pretty_url}")


# Fluxos que não são HTTP
def tcp_start(flow: tcp.TCPFlow) -> None:
    flow.kill()


def udp_start(flow: udp.UDPFlow) -> None:
    flow.kill()


# Consultas DNS recebem erro na hora, como numa rede sem saída
def dns_request(flow: dns.DNSFlow) -> None:
    flow.response = flow.request.fail(response_codes.SERVFAIL)
    name = flow.request.questions[0].name if flow.request.questions else "?"
    emit("dns", name)
