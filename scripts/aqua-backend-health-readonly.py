import ftplib, hashlib, hmac, importlib.util, json, os, re, ssl, time
from urllib.parse import urlsplit
from urllib.request import Request
from urllib.error import HTTPError
spec=importlib.util.spec_from_file_location('aqua_deploy','scripts/aquathanhxuan-remote-unzip.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
admin,_=mod.validate_url(mod.env_value(os.environ['ENV_FILE'],'WC_URL'))
_,host=mod.validate_url(mod.env_value(os.environ['ENV_FILE'],'WC_URL_CLIENT'))
assert admin=='https://admin.aquathanhxuan.com' and host=='aquathanhxuan.com'
def result(label,request):
    try:
        try:
            with mod.OPENER.open(request,timeout=20) as r:
                status=r.status;typ=r.headers.get('Content-Type','');raw=r.read(100001)
        except HTTPError as r:
            status=r.code;typ=r.headers.get('Content-Type','');raw=r.read(100001)
        body=raw.decode('utf-8','replace')
        category='empty' if not body.strip() else 'non-json'
        try:
            data=json.loads(body);category='json'
            if isinstance(data,dict):
                for k in ('ok','protocol','result','enabled','code'):
                    if k in data and (isinstance(data[k],(bool,int)) or (isinstance(data[k],str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,60}',data[k]))):
                        print(label+' '+k+'='+str(data[k]))
        except (ValueError,TypeError):
            if 'critical error' in body.lower(): category='wp-critical-error'
            elif '<html' in body.lower() or '<!doctype' in body.lower(): category='html'
            elif 'fatal error' in body.lower():category='php-fatal'
        print(label+' status='+str(status)+' type='+typ.split(';')[0][:60]+' bytes='+str(len(raw))+' category='+category)
    except Exception as e:
        print(label+' FAILED '+type(e).__name__)
for label,path in [('REST_ROOT','/wp-json/'),('PUBLIC_BRANDING','/wp-json/esc-agent/v1/public-branding'),('WP_LOGIN','/wp-login.php')]:
    result(label,Request(admin+path,method='GET'))
payload={'action':'live_worker_wake','host':host,'target':'/domains/aquathanhxuan.com/public_html/','health_only':True}
raw=json.dumps(payload,sort_keys=True,separators=(',',':')).encode()
ts=str(int(time.time()))
sig=hmac.new(os.environ['SOURCE_REPO_PAT'].encode(),ts.encode()+b'\n'+raw,hashlib.sha256).hexdigest()
result('SIGNED_WAKE',Request(admin+'/aquathanhxuan-unzip.php',data=raw,headers={'Content-Type':'application/json','X-Esc-Deploy-Timestamp':ts,'X-Esc-Deploy-Signature':sig},method='POST'))
raw=os.environ['FTP_SERVER'].strip()
if '://' not in raw:raw='ftp://'+raw
u=urlsplit(raw);assert u.hostname and u.scheme in ('ftp','ftps') and u.port in (None,21) and not u.username and not u.password and not u.path.strip('/')
ftp=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=15)
try:
    ftp.connect(u.hostname,u.port or 21);ftp.auth();ftp.login(os.environ['FTP_USERNAME'],os.environ['FTP_PASSWORD']);ftp.prot_p();ftp.voidcmd('TYPE I')
    scope='/domains/admin.aquathanhxuan.com'
    for direct,name in [(scope+'/public_html','error_log'),(scope+'/public_html/wp-content','debug.log'),(scope+'/logs','error.log')]:
        try:
            ftp.cwd(direct)
            if ftp.pwd().rstrip('/')!=direct:continue
            size=ftp.size(name)
            if size is None:continue
            chunks=[]
            ftp.retrbinary('RETR '+name,chunks.append,rest=max(0,size-65536))
            tail=b''.join(chunks)[-65536:].decode('utf-8','replace')
            count=0
            for line in tail.splitlines()[-200:]:
                if not re.search(r'Fatal error|Parse error|Uncaught (?:Error|TypeError)',line,re.I):continue
                file=re.search(r'(?:/|\\)([A-Za-z0-9_.-]+\.php)(?::| on line )(\d+)',line)
                kind=re.search(r'Call to undefined function [A-Za-z0-9_\\]+\(\)|Cannot redeclare [A-Za-z0-9_\\]+\(\)|Class "[A-Za-z0-9_\\]+" not found|Failed opening required|Uncaught TypeError|Parse error',line)
                if file:
                    print('FATAL_METADATA '+name+' '+file.group(1)+':'+file.group(2)+' '+(kind.group(0) if kind else 'PHP fatal'))
                    count+=1
            print('LOG_SCAN '+name+' fatal_metadata='+str(count))
        except Exception as e:
            print('LOG_SCAN '+name+' unavailable '+type(e).__name__)
finally:
    try:ftp.quit()
    except Exception:ftp.close()
