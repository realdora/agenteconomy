#!/usr/bin/python3
"""Collect outside Node's child-process context; no HTTP or privileged commands."""
import json
import pathlib
import subprocess
import sys

def collect():
    def run(args):
        return subprocess.check_output(args, text=True, timeout=10)
    return {
        'first': int(run(['/usr/sbin/sysctl', '-n', 'net.inet.ip.portrange.first']).strip()),
        'last': int(run(['/usr/sbin/sysctl', '-n', 'net.inet.ip.portrange.last']).strip()),
        'tcp': run(['/usr/sbin/netstat', '-anv', '-p', 'tcp']),
        'osVersion': run(['/usr/bin/sw_vers', '-productVersion']).strip(),
    }

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: network-health-runner.py PILOT_ROOT')
    try:
        snapshot = collect()
    except Exception:
        snapshot = {'error': 'collector-failed'}
    script = pathlib.Path(__file__).with_name('network-health.mjs')
    subprocess.run(['/opt/homebrew/bin/node', str(script), sys.argv[1], '--stdin'],
                   input=json.dumps(snapshot), text=True, timeout=15, check=True)
