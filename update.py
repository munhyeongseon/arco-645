"""Fetch full public CSV, validate and append only. Existing draws never silently changed."""
import csv,io,json,datetime,pathlib,urllib.request,os,sys
ROOT=pathlib.Path(__file__).resolve().parent
URL='https://cashlogy.kr/lotto/excel.csv'
def parse(text):
    rows=[]
    for r in csv.DictReader(io.StringIO(text.lstrip('\ufeff'))):
        rows.append(dict(round=int(r['drwNo']),date=r['drwNoDate'],numbers=sorted(int(r[f'n{i}']) for i in range(1,7)),bonus=int(r['bonus'])))
    return validate(rows)
def validate(rows):
    rows=sorted(rows,key=lambda r:r['round']);prev=None
    if not rows:raise ValueError('empty')
    for i,r in enumerate(rows,1):
        date=datetime.date.fromisoformat(r['date']);nums=r['numbers']+[r['bonus']]
        if r['round']!=i or len(nums)!=7 or len(set(nums))!=7 or any(type(n)!=int or not 1<=n<=45 for n in nums) or (prev and (date-prev).days!=7):raise ValueError(f'invalid draw {i}')
        prev=date
    return rows
def merge(old,new):
    for a,b in zip(old,new):
        if a!=b:raise ValueError(f'historical conflict {a["round"]}')
    return new if len(new)>len(old) else old
def main():
    p=ROOT/'draws.json';old=validate(json.loads(p.read_text()))
    if len(sys.argv)>1:text=pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig')
    else:
        req=urllib.request.Request(URL,headers={'User-Agent':'ARCO645 research data update/0.4'})
        with urllib.request.urlopen(req,timeout=30) as r:text=r.read(5_000_000).decode('utf-8-sig')
    new=merge(old,parse(text));tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(new,separators=(',',':')),encoding='utf-8');os.replace(tmp,p);print(f'{len(old)} -> {len(new)}')
if __name__=='__main__':main()
