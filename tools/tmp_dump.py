import sys, json
sys.path.insert(0, 'tools')
import web_check as w
real = w.check_host
def check_host(h, us, names, today, onsite={}):
    us = [u for u in us if u in onsite]
    return real(h, us, names, today, onsite) if us else {}
w.check_host = check_host; w.WORKERS = 80
w.apply = lambda p: None
w.main(10 ** 9, [54, 72, 4, 32])
o = json.load(open(w.OUT)); print('DAY ' + o['t'])
for u, v in o['res'].items(): print('ANS ' + json.dumps([u, v], ensure_ascii=False))
