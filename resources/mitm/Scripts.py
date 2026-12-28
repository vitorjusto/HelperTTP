import ast
import contextlib
import io
import json
import re

from mitmproxy import ctx

CALL = re.compile(r"\{\{\s*([^{}()]+?)\s*\(\s*\)\s*\}\}")


def has_call(value) -> bool:
    if isinstance(value, str):
        return CALL.search(value) is not None
    if isinstance(value, dict):
        return any(has_call(v) for v in value.values())
    if isinstance(value, list):
        return any(has_call(v) for v in value)
    return False


def execute(code: str) -> str:
    tree = ast.parse(code)
    function = ast.parse("def _script():\n    pass").body[0]
    function.body = tree.body or function.body
    tree.body = [function]
    namespace = {}
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        exec(compile(tree, "<script>", "exec"), namespace)
        result = namespace["_script"]()
    if result is None:
        return output.getvalue().strip()
    if isinstance(result, (dict, list)):
        return json.dumps(result)
    return str(result)


def resolve(value, scripts: dict):
    if isinstance(value, dict):
        return {k: resolve(v, scripts) for k, v in value.items()}
    if isinstance(value, list):
        return [resolve(v, scripts) for v in value]
    if not isinstance(value, str):
        return value

    def replace(match):
        name = "".join(match.group(1).split())
        if name not in scripts:
            ctx.log.warn(f"HelperTTP: script '{name}' não encontrado")
            return match.group(0)
        try:
            return execute(scripts[name])
        except (Exception, SystemExit) as e:
            ctx.log.error(f"HelperTTP: erro no script '{name}': {e!r}")
            return match.group(0)

    return CALL.sub(replace, value)
