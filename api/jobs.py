"""Single-worker schedules and outbox. External delivery is explicitly opt-in."""
import json,os,time,sqlite3,ssl,smtplib
from email.message import EmailMessage
from urllib.parse import urlsplit
from .store import db,home,audit
from .reports import export

def notify(c,d,msg,t):
    for channel in ('dashboard','email','push','sms'):
        active=c.execute('SELECT 1 FROM subscriptions WHERE owner=? AND channel=? AND active=1',(d['owner'],channel)).fetchone()
        mode='recorded' if channel=='dashboard' else 'simulated' if channel=='sms' else 'queued' if active else 'disabled'
        if mode in ('queued','simulated') and c.execute('SELECT 1 FROM outbox WHERE device=? AND channel=? AND message=? AND at>?',(d['id'],channel,msg,t-300)).fetchone():
            mode='cooldown'
        c.execute('INSERT INTO outbox(device,message,channel,at,state,retry) VALUES(?,?,?,?,?,?)',(d['id'],msg,channel,t,mode,t))

def transition(c,d,kind,action,reason,t):
    args=d['id'],kind
    if action=='open':
        changed=c.execute('INSERT OR IGNORE INTO incidents(device,kind,evidence,opened) VALUES(?,?,?,?)',(*args,reason,t)).rowcount
    elif action=='close':
        changed=c.execute('UPDATE incidents SET resolved=? WHERE device=? AND kind=? AND resolved IS NULL',(t,*args)).rowcount
    else:
        return
    if changed:
        notify(c,d,kind+' / '+action,t)
        audit(c,d['id'],action+' '+kind)

def allowed_push(url):
    u=urlsplit(url)
    return u.scheme=='https' and not u.username and u.port in (None,443) and u.hostname in ('fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns2-par02p.notify.windows.com')

def deliver(channel,target,msg):
    if os.getenv('DW_DELIVERY')!='enabled':
        return 'test-only'
    if channel=='email':
        mail=EmailMessage()
        mail['To']=os.environ['DW_MAIL_TO']
        mail['From']=os.environ['DW_MAIL_FROM']
        mail['Subject']='Smart City Drainage bench update'
        mail.set_content(msg)
        with smtplib.SMTP_SSL(os.environ['DW_SMTP_HOST'],465,context=ssl.create_default_context(),timeout=8) as server:
            server.login(os.environ['DW_SMTP_USER'],os.environ['DW_SMTP_PASSWORD'])
            server.send_message(mail)
    elif channel=='push':
        from pywebpush import webpush
        sub=json.loads(target)
        if not allowed_push(sub['endpoint']):
            raise ValueError('Unsupported push origin')
        webpush(subscription_info=sub,data=msg,vapid_private_key=os.environ['DW_VAPID_KEY'],
                vapid_claims={'sub':os.environ['DW_VAPID_CONTACT']},timeout=8)
    else:
        raise ValueError('Unsupported channel')
    return 'sent'

def dispatch(now):
    with db() as c:
        job=c.execute("""SELECT o.*,s.target,s.active FROM outbox o JOIN devices d ON d.id=o.device
        LEFT JOIN subscriptions s ON s.owner=d.owner AND s.channel=o.channel
        WHERE o.state='queued' AND o.retry<=? ORDER BY o.id LIMIT 1""",(now,)).fetchone()
    if not job:
        return
    attempts=job['attempts']+1
    try:
        state=deliver(job['channel'],job['target'],'Bench: '+job['message']+'. Review the private dashboard.') if job['active'] else 'cancelled'
        log=state
    except Exception as exc:
        state='queued' if attempts<4 else 'failed'
        log=type(exc).__name__
    with db() as c:
        c.execute("UPDATE outbox SET attempts=?,state=?,log=log||?,retry=? WHERE id=?",
                  (attempts,state,f'{int(now)} {log}\n',now+30*2**attempts,job['id']))

def tick(now=None):
    now=now or time.time()
    with db() as c:
        for d in c.execute('SELECT * FROM devices').fetchall():
            if d['last'] and now-d['last']>=30:
                transition(c,d,'offline','open','No fresh timestamped measurement for 30 seconds',now)
            if d['due'] and d['due']<=now:
                transition(c,d,'maintenance','open','Scheduled check due',now)
            for inc in c.execute('SELECT * FROM incidents WHERE device=? AND resolved IS NULL AND acknowledged IS NULL AND escalated=0 AND opened<=?',(d['id'],now-300)).fetchall():
                notify(c,d,inc['kind']+' / review overdue',now)
                c.execute('UPDATE incidents SET escalated=1 WHERE id=?',(inc['id'],))
            for period,size in [('daily',86400),('weekly',604800)]:
                end=int(now//size)*size
                if not c.execute('SELECT 1 FROM reports WHERE device=? AND period=? AND end=?',(d['id'],period,end)).fetchone():
                    c.execute('INSERT INTO reports VALUES(?,?,?,?)',(d['id'],period,end,export(c,d,end-size,end)))
        day=int(now//86400)
        if not c.execute("SELECT 1 FROM jobs WHERE id='backup' AND at=?",(day,)).fetchone():
            directory=home()/'backups'
            directory.mkdir(exist_ok=True)
            target=sqlite3.connect(directory/f'{day}.db')
            try:
                read=sqlite3.connect(home()/'drain.db')
                try:
                    read.backup(target)
                finally:
                    read.close()
            finally:
                target.close()
            c.execute("INSERT OR REPLACE INTO jobs VALUES('backup',?)",(day,))
            for f in sorted(directory.glob('*.db'))[:-7]:
                if f.stem.isdecimal():
                    f.unlink()
    dispatch(now)
