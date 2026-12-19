"""Gera um cenário local a partir da planilha de partida com valores em cache."""
import sys, json, base64, io, unicodedata
from pathlib import Path
from openpyxl import load_workbook

src = io.BytesIO(base64.b64decode(sys.stdin.read())) if sys.argv[1]=='-' else sys.argv[1]
w = load_workbook(src, data_only=True, read_only=True)
def rows(name):
    return list(w[name].values)
stock = rows('CONTROLE ESTOQUE')[4:11]
mix = rows('TRAÇOS USINAS')
names = list(mix[3][3:13])
def key(name):
    return ''.join(c for c in unicodedata.normalize('NFD', name.upper()) if c.isalnum())

expected = ['Rachão','Brita 2','Brita 1','Brita 0','Pedrisco','Pó de pedra','Areia','Cimento','CAP 50/70','CAP 70/85']
if list(map(key,names))!=list(map(key,expected)) or [key(r[0]) for r in stock]!=list(map(key,names[:7])):
    raise ValueError('Confira a ordem dos materiais da planilha')
materials = [dict(density=r[2],goal=r[1]) for r in stock]
recipes = [dict(name=r[0],unit=r[2],kg={j:n for j,n in enumerate(r[3:13]) if n}) for r in mix[4:10]]
original = [key(x['name']) for x in recipes]
labels = ['Concreto FCK 15 MPa','Concreto FCK 20 MPa','BGS','BGMC 5%','CBUQ Faixa C','CBUQ Binder']
if original != list(map(key,['CONC. FCK 15 Mpa','CONC. FCK 20 Mpa','BGS','BGMC 5%','CBUQ FX C','CBUQ BINDER'])):
    raise ValueError('Confira a sequência dos seis traços')
for recipe,label in zip(recipes,labels):
    recipe['name']=label
events = []
measure = [r for r in rows('TOPOGRAFIA SEMANAL')[4:] if r[0] and r[2] is not None]
cut = min(r[0] for r in measure)
for r in measure:
    if r[0]==cut:
        events.append(dict(type='survey',i=names.index(r[1]),volume=r[2],density=r[3],date=cut.date().isoformat(),note='Abertura simulada'))
for sheet in ['SAÍDAS BALANÇA','SAÍDAS USINADAS']:
    for j,r in enumerate(rows(sheet)[4:],5):
        if not r[0] or r[0]<=cut: continue
        date=r[0].date().isoformat()
        if sheet=='SAÍDAS BALANÇA':
            events.append(dict(type='scale',date=date,doc=str(r[1] or f'SIM-B-{j}'),i=names.index(r[2]),note=r[4] or 'Simulação',qty=r[5]))
        else:
            events.append(dict(type='mix',date=date,doc=f'SIM-U-{j}',recipe=original.index(key(r[1])),note=r[3] or 'Simulação',qty=r[2]))
events.sort(key=lambda e:e['date'])
Path('cenario.json').write_text(json.dumps(dict(materials=materials,recipes=recipes,events=events),ensure_ascii=False,indent=2),encoding='utf8')
print(len(events),'movimentos no cenário')
