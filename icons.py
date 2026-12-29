# Writes icons.js: only the lucide icons app.js uses, so builds do not read the whole library.
import re,os
s=open('app.js').read(); names=[n.strip() for n in re.search(r'import \{([^}]*)\} from "(?:lucide|\./icons\.js)"',s).group(1).split(',') if n.strip()]
d='node_modules/lucide/dist/esm/icons/'; have=set(os.listdir(d)); out=[]; miss=[]
for n in names:
    o=n.split(' as ')[0]; k=re.sub(r'([a-z])([A-Z0-9])',r'\1-\2',o); k=re.sub(r'([A-Z])([A-Z][a-z])',r'\1-\2',k).lower()
    k={'Fingerprint':'fingerprint-pattern','Trash2':'trash','FileJson':'file-braces','ShieldAlert':'shield-exclamation-point'}.get(o,k)
    f=next((k+e for e in('.mjs','.js') if k+e in have),None)
    (out.append(f'export {{ default as {o} }} from "./{d}{f}";') if f else miss.append(o))
open('icons.js','w').write('\n'.join(out)+'\n'); open('app.js','w').write(s.replace('} from "lucide";','} from "./icons.js";'))
print(len(out),'missing',miss)
