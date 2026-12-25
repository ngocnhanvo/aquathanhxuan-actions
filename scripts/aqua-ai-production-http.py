"""Authenticated read-only acceptance of the rendered WP prompt form."""
import http.cookiejar, os, re, ssl, sys
from html.parser import HTMLParser
from urllib.parse import urlencode, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, HTTPCookieProcessor, HTTPSHandler, Request

ADMIN='https://admin.aquathanhxuan.com'
FRONT='https://aquathanhxuan.com'
class RestrictedRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        parsed=urlsplit(newurl)
        if parsed.scheme!='https' or parsed.hostname!=urlsplit(req.full_url).hostname or parsed.port not in (None,443) or parsed.username or parsed.password:
            raise RuntimeError('Unexpected cross-origin login redirect; stopped')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
cookies=http.cookiejar.CookieJar()
opener=build_opener(RestrictedRedirect(),HTTPCookieProcessor(cookies),HTTPSHandler(context=ssl.create_default_context()))
def get(url,data=None):
    host=urlsplit(url).hostname
    assert host in ('admin.aquathanhxuan.com','aquathanhxuan.com')
    req=Request(url,data=data,headers={'User-Agent':'Mozilla/5.0 WordPress read-only acceptance','Accept':'text/html,application/json','Referer':ADMIN+'/wp-login.php'} if host.startswith('admin.') else {'User-Agent':'Mozilla/5.0 WordPress read-only acceptance'})
    with opener.open(req,timeout=25) as response:
        assert response.status==200, 'Expected HTTP 200'
        return response.geturl(),response.read(4_000_000).decode('utf-8',errors='replace')

class Form(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.fields={};self.textares={};self.labels={};self.active=None;self.label=None;self.captcha=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='input':
            name=a.get('name','')
            self.fields[name]=a
            self.captcha |= any(x in (name+' '+a.get('id','')).lower() for x in ('captcha','math','turnstile')) or a.get('type')=='number'
        if tag=='textarea':
            self.active=a.get('id','')
            self.textares[self.active]=[a,'']
        if tag=='label':
            self.label=a.get('for','')
            self.labels[self.label]=''
    def handle_data(self,data):
        if self.active is not None:self.textares[self.active][1]+=data
        if self.label is not None:self.labels[self.label]+=data
    def handle_endtag(self,tag):
        if tag=='textarea':self.active=None
        if tag=='label':self.label=None
def parse(doc):
    f=Form();f.feed(doc)
    return f
try:
    login_url,doc=get(ADMIN+'/wp-login.php')
    f=parse(doc)
    assert 'log' in f.fields and 'pwd' in f.fields and not f.captcha, 'Unexpected owner login or authentication challenge'
    target=ADMIN+'/wp-admin/admin.php?page=esc-ai-admin-models'
    login_data=urlencode({'log':os.environ['WP_ADMIN_USERNAME'],'pwd':os.environ['WP_ADMIN_PASSWORD'],'wp-submit':f.fields.get('wp-submit',{}).get('value','Log In'),'redirect_to':target,'testcookie':'1'}).encode()
    final,doc=get(ADMIN+'/wp-login.php',login_data)
    assert urlsplit(final).path.startswith('/wp-admin/'), 'WordPress administrator login not confirmed'
    final,doc=get(target)
    assert urlsplit(final).query=='page=esc-ai-admin-models', 'Expected actual AI configuration route'
    f=parse(doc)
    sizes=[]
    for field,label in [('aqua-prompt-planner','Tiếp nhận (Planner)'),('aqua-prompt-synthesis','Phản hồi')]:
        attrs,value=f.textares[field]
        assert value.strip() and 'disabled' not in attrs and 'readonly' not in attrs, 'Prompt does not contain editable effective value'
        assert f.labels.get(field,'').strip()==label, 'Prompt label mismatch'
        sizes.append(len(value.strip()))
    assert 'Xóa nội dung một ô rồi lưu để khôi phục mặc định' in doc
    assert 'aqua-llm-queues' in doc and 'aqua-current-llms' not in doc
    print('PASS: authenticated WordPress rendered both editable effective prompts, lengths='+str(sizes[0])+'/'+str(sizes[1])+'; default reset help present')
    print('PASS: unified LLM page retained, legacy summary absent; no CMS writes or LLM calls')
    get(ADMIN+'/wp-json/esc-agent/v1/public-branding')
    get(FRONT)
    print('PASS: public branding and storefront HTTP 200')
except Exception as e:
    print('FAIL: '+type(e).__name__+': '+str(e).splitlines()[0],file=sys.stderr)
    sys.exit(1)
