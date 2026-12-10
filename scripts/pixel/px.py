#!/usr/bin/env python3
"""Drive the Job Bot app on a USB-attached Android phone (Kyle's Pixel) for testing.

  px.py start                 unlock, keep the screen on for 10 min, forward the dev ports
  px.py done                  restore the 30 s screen timeout and lock the phone
  px.py install [--release]   build and install the app (debug loads JS from the dev server on 8096)
  px.py launch                open the app (debug: pointed at the dev server)
  px.py texts                 list the text on screen, with tap positions
  px.py tap <text>            tap the first element whose text or label contains <text>
  px.py type <text>           type into the focused field
  px.py clear                 empty the focused field
  px.py key <back|enter|...>  press a key
  px.py swipe up|down         scroll
  px.py shot <name>           screenshot to $SCRATCH/pixel/<name>.png and print the path
  px.py wait <text> [secs]    wait until <text> is on screen

Only touches com.kessenma.jobbot. Ports forwarded on `start`: 8096 (NitroUI dev server),
3010 (web dev server), 3443 (local HTTPS web image). Set ANDROID_SERIAL to pick a device.
"""
import os, re, subprocess, sys, time, xml.etree.ElementTree as ET
from pathlib import Path

APP = 'com.kessenma.jobbot'
ROOT = Path(__file__).resolve().parents[2]
SDK = Path.home() / 'Library/Android/sdk'
ADB = os.environ.get('ADB') or str(SDK / 'platform-tools/adb')
SCRATCH = Path(os.environ.get('SCRATCH', Path.home() / '.hermes/cache/scratch')) / 'pixel'
PORTS = [8096, 3010, 3443]


def serial() -> str:
    if os.environ.get('ANDROID_SERIAL'):
        return os.environ['ANDROID_SERIAL']
    out = subprocess.run([ADB, 'devices'], capture_output=True, text=True).stdout.splitlines()[1:]
    for line in out:
        parts = line.split()
        if len(parts) == 2 and parts[1] == 'device' and not parts[0].startswith('emulator-'):
            return parts[0]
    sys.exit('No USB Android device found.')


def adb(*args: str, check=True, capture=True) -> str:
    r = subprocess.run([ADB, '-s', serial(), *args], capture_output=capture, text=True)
    if check and r.returncode != 0:
        sys.exit(f"adb {' '.join(args)} failed: {r.stderr or r.stdout}")
    return r.stdout if capture else ''


def hermes_android(cmd: str) -> None:
    tool = Path.home() / 'bin/hermes-android'
    if tool.exists():
        subprocess.run([str(tool), cmd], env={**os.environ, 'ANDROID_SERIAL': serial(), 'ADB': ADB})


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/px-ui.xml')
    xml = adb('shell', 'cat', '/sdcard/px-ui.xml')
    root = ET.fromstring(xml[xml.index('<'):])
    for n in root.iter('node'):
        label = (n.get('text') or '').strip() or (n.get('content-desc') or '').strip()
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
        if label and m:
            x1, y1, x2, y2 = map(int, m.groups())
            yield label, (x1 + x2) // 2, (y1 + y2) // 2, n


def find(text: str):
    t = text.lower()
    exact = None
    for label, x, y, n in nodes():
        if label.lower() == t:
            return label, x, y
        if exact is None and t in label.lower():
            exact = (label, x, y)
    return exact


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'start':
        hermes_android('unlock')
        adb('shell', 'settings', 'put', 'system', 'screen_off_timeout', '600000')
        for p in PORTS:
            adb('reverse', f'tcp:{p}', f'tcp:{p}')
        print('ready', serial())
    elif cmd == 'done':
        adb('shell', 'settings', 'put', 'system', 'screen_off_timeout', '30000')
        for p in PORTS:
            adb('reverse', '--remove', f'tcp:{p}', check=False)
        hermes_android('done')
    elif cmd == 'install':
        release = '--release' in args
        env = {**os.environ, 'JAVA_HOME': '/opt/homebrew/opt/openjdk@17', 'ANDROID_HOME': str(SDK),
               'NITRO_DEV_SERVER_URL': 'http://localhost:8096',
               'PATH': f"{Path.home()}/.bun/bin:/opt/homebrew/opt/openjdk@17/bin:{SDK}/platform-tools:{os.environ['PATH']}"}
        build = ['bunx', 'nitro-ui', 'android', '--build-only', '--abi', 'arm64-v8a'] + (['--release'] if release else [])
        subprocess.run(build, cwd=ROOT / 'apps/mobile', env=env, check=True)
        apk = ROOT / 'apps/mobile/android/app/build/outputs/apk' / ('release/app-release.apk' if release else 'debug/app-debug.apk')
        print(adb('install', '-r', str(apk)).strip())
    elif cmd == 'launch':
        adb('shell', 'am', 'force-stop', APP)
        extra = [] if '--release' in args else ['--es', 'NitroUIDevServerURL', 'http://localhost:8096']
        adb('shell', 'am', 'start', '-n', f'{APP}/.MainActivity', *extra)
    elif cmd == 'texts':
        for label, x, y, _ in nodes():
            print(f'{x:5} {y:5}  {label[:80]}')
    elif cmd == 'tap':
        hit = find(' '.join(args))
        if not hit:
            sys.exit(f"Not on screen: {' '.join(args)}")
        adb('shell', 'input', 'tap', str(hit[1]), str(hit[2]))
        print('tapped', hit[0])
    elif cmd == 'type':
        text = ' '.join(args).replace(' ', '%s').replace("'", "\\'").replace('&', '\\&')
        adb('shell', 'input', 'text', text)
    elif cmd == 'clear':
        # Empties the focused text field.
        adb('shell', 'input', 'keyevent', 'KEYCODE_MOVE_END')
        adb('shell', 'input', 'keyevent', *(['KEYCODE_DEL'] * 80))
    elif cmd == 'key':
        adb('shell', 'input', 'keyevent', 'KEYCODE_' + args[0].upper())
    elif cmd == 'swipe':
        down = args and args[0] == 'down'
        adb('shell', 'input', 'swipe', '540', '700' if down else '1700', '540', '1700' if down else '700', '300')
    elif cmd == 'shot':
        SCRATCH.mkdir(parents=True, exist_ok=True)
        out = SCRATCH / f'{args[0] if args else "shot"}.png'
        with open(out, 'wb') as f:
            subprocess.run([ADB, '-s', serial(), 'exec-out', 'screencap', '-p'], stdout=f, check=True)
        print(out)
    elif cmd == 'wait':
        text, secs = args[0], float(args[1]) if len(args) > 1 else 20
        end = time.time() + secs
        while time.time() < end:
            if find(text):
                print('found', text)
                return
            time.sleep(1)
        sys.exit(f'Timed out waiting for: {text}')
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
