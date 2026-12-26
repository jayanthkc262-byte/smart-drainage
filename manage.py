"""Private local administration. Run in the project root."""
from pathlib import Path
import argparse,os,sys,threading,webbrowser,time,subprocess
from api.store import home,db,provision,rotate,migrate
def main():
    parser=argparse.ArgumentParser()
    cmds=parser.add_subparsers(dest='command',required=True)
    p=cmds.add_parser('add')
    p.add_argument('owner')
    p.add_argument('device')
    p.add_argument('--source',choices=['simulator','legacy','hardware'],default='hardware')
    p=cmds.add_parser('rotate')
    p.add_argument('kind',choices=['device','owner'])
    p.add_argument('id')
    cmds.add_parser('init')
    cmds.add_parser('local')
    cmds.add_parser('simulate')
    args=parser.parse_args()
    migrate()
    if args.command=='add':
        owner,key=provision(args.owner,args.device,args.source)
        if owner:print('Owner key, shown once:',owner)
        print('Device key, shown once:',key)
    if args.command=='rotate':
        print('Replacement key, shown once:',rotate(args.kind,args.id))
    if args.command=='simulate':
        keypath=home()/'sim.key'
        if not keypath.exists():sys.exit('Run local setup first.')
        os.environ['DW_DEVICE_KEY']=keypath.read_text().strip()
        os.environ['DW_URL']='http://127.0.0.1:8765'
        sys.argv=['simulator','--send']
        import runpy
        runpy.run_module('hardware.simulator',run_name='__main__')
    if args.command=='local':
        import uvicorn
        os.environ['DW_LOCAL']='1'
        os.environ['DW_DELIVERY']='test'
        os.environ['DW_ALLOW_LLM']='0'
        with db() as c:
            first=not c.execute('SELECT 1 FROM owners').fetchone()
        if first:
            owner,sim=provision('local','SIM-01','simulator')
            with db() as c:
                c.execute('UPDATE devices SET mount=50,max_cm=45 WHERE id=?',('SIM-01',))
            for name,key in [('owner',owner),('sim',sim)]:
                path=home()/(name+'.key')
                with path.open('x') as f:f.write(key)
                path.chmod(0o600)
        if (home()/'owner.key').exists():
            print('Use the local owner key from',home()/'owner.key',flush=True)
            if sys.platform=='win32':
                subprocess.Popen(['notepad.exe',str(home()/'owner.key')])
        if os.getenv('DW_NO_BROWSER')!='1':
            threading.Timer(2,lambda:webbrowser.open('http://127.0.0.1:8765')).start()
        uvicorn.run('api.main:app',host='127.0.0.1',port=8765,proxy_headers=False)
if __name__=='__main__':main()
