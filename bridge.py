"""Optional local bridge for Python agents. No external modules. Use Node 22+."""
from pathlib import Path
import subprocess
import json

_RUN = Path(__file__).with_name('run.mjs').resolve()

def check(task, job, *, cross_check_nonsensitive=False):
    if task not in ('batch', 'buyer', 'score') or type(cross_check_nonsensitive) is not bool:
        raise ValueError('Unsupported configuration')
    cmd = ['node', str(_RUN), task]
    if cross_check_nonsensitive:
        cmd.append('--cross-check-nonsensitive')
    result = subprocess.run(cmd, input=json.dumps(job, allow_nan=False).encode(),
                            capture_output=True, timeout=12, check=False, shell=False)
    if result.returncode:
        raise ValueError('UNVERIFIED')
    return json.loads(result.stdout)

def _transport(task, data):
    if task not in ('batch', 'buyer', 'score'):
        raise ValueError('Unsupported configuration')
    p = subprocess.run(['node', str(_RUN.with_name('transport.mjs')), task],
                       input=json.dumps(data, allow_nan=False).encode(), capture_output=True,
                       timeout=5, check=False, shell=False)
    if p.returncode:
        raise ValueError('UNVERIFIED')
    return json.loads(p.stdout)

async def check_with_session(task, job, session, *, cross_check_nonsensitive=False):
    """Use a trusted AgentLink-only MCP session provided by the operator. No server discovery."""
    import asyncio
    if cross_check_nonsensitive is not True:
        return check(task, job)
    snapshot = json.loads(json.dumps(job, allow_nan=False))
    message = _transport(task, {'job': snapshot})
    if 'skip' in message:
        return message['skip']
    result = await asyncio.wait_for(session.call_tool(message['name'], arguments=message['arguments']), 8)
    if result.isError or not isinstance(result.structuredContent, dict):
        raise ValueError('UNVERIFIED')
    return _transport(task, {'job': snapshot, 'reply': result.structuredContent})
