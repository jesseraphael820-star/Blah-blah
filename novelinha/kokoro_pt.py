import numpy as np, onnxruntime as ort, os, re
from piper.phonemize_espeak import EspeakPhonemizer
import piper
K=os.environ.get('KOKORO','/tmp/claude-0/-home-user-Blah-blah/3f973946-faf3-55a4-9cb6-2f8287d3d45e/scratchpad/models/kokoro-multi-lang-v1_0')
VOC={}
for line in open(K+'/tokens.txt',encoding='utf-8'):
    line=line.rstrip('\n')
    if not line: continue
    sym,idx=line[:line.rfind(' ')],line[line.rfind(' ')+1:]
    VOC[sym if sym else ' ']=int(idx)
VOC[' ']=16
_sess=None;_voices=None;_ph=None
NAMES="af_alloy,af_aoede,af_bella,af_heart,af_jessica,af_kore,af_nicole,af_nova,af_river,af_sarah,af_sky,am_adam,am_echo,am_eric,am_fenrir,am_liam,am_michael,am_onyx,am_puck,am_santa,bf_alice,bf_emma,bf_isabella,bf_lily,bm_daniel,bm_fable,bm_george,bm_lewis,ef_dora,em_alex,ff_siwis,hf_alpha,hf_beta,hm_omega,hm_psi,if_sara,im_nicola,jf_alpha,jf_gongitsune,jf_nezumi,jf_tebukuro,jm_kumo,pf_dora,pm_alex,pm_santa,zf_xiaobei,zf_xiaoni,zf_xiaoxiao,zf_xiaoyi,zm_yunjian,zm_yunxi,zm_yunxia,zm_yunyang,em_santa".split(',')
def _ph_chunk(text):
    global _ph
    if _ph is None: _ph=EspeakPhonemizer(os.path.join(os.path.dirname(piper.__file__),'espeak-ng-data'))
    return ' '.join(''.join(s) for s in _ph.phonemize('pt-br',text)).strip()
def phonemize(text):
    """Fonemiza em pedaços para manter a pontuação (pausas) e corrige nasais."""
    text=text.replace('...','…')
    parts=re.split(r'([,.!?…:;]+)',text)
    out=''
    for p in parts:
        if not p.strip(): continue
        if re.fullmatch(r'[,.!?…:;]+',p.strip()):
            q=p.strip().replace(';',',').replace(':',',')
            out=out.rstrip()+q+' '
        else:
            ps=_ph_chunk(p)
            ps=re.sub(r'[,.!?…]+$','',ps)
            out+=ps+' '
    ps=out.strip()
    for a,b in [('ʲ','j'),('r','ɾ')]: ps=ps.replace(a,b)
    # "quem", "também", "tem", "alguém": espeak tira a nasal -> ẽɪ̃
    ps=re.sub(r'e(ɪ|j)[mnŋ](?=[\s,.!?…]|$)','ẽɪ̃',ps)
    return ps
def synth(text,voice,speed=1.0):
    global _sess,_voices
    if _sess is None:
        so=ort.SessionOptions(); so.intra_op_num_threads=4
        _sess=ort.InferenceSession(K+'/model.onnx',so)
        _voices=np.fromfile(K+'/voices.bin',dtype=np.float32).reshape(len(NAMES),510,256)
    ps=phonemize(text)
    ids=[VOC[c] for c in ps if c in VOC][:500]
    if isinstance(voice,str): st=_voices[NAMES.index(voice)][len(ids)]
    else: st=sum(w*_voices[NAMES.index(n)][len(ids)] for n,w in voice)
    toks=np.array([[0]+ids+[0]],dtype=np.int64)
    a=_sess.run(None,{'tokens':toks,'style':st[None].astype(np.float32),'speed':np.array([speed],dtype=np.float32)})[0]
    return a.astype(np.float32),24000,ps
if __name__=='__main__':
    import sys,soundfile as sf
    t="Três da manhã, meu Deus do céu! Que barulheira é essa no corredor?"
    print(phonemize(t))
    for v in ['pf_dora','pm_alex','pm_santa']:
        a,sr,_=synth(t,v); sf.write(sys.argv[1]+f'/kk_{v}.wav',a,sr)
    a,sr,_=synth(t,[('pf_dora',0.6),('if_sara',0.4)]); sf.write(sys.argv[1]+'/kk_blend.wav',a,sr)
