# -*- coding: utf-8 -*-
"""A CHAVE DO 302 — roteiro em forma de linha do tempo.

Tudo que acontece no filme (falas, sons, movimentos de câmera, objetos)
é declarado aqui. voices.py gera as falas; mix.py e render.py leem a
linha do tempo compilada por build_timeline().
"""
import hashlib

FPS = 60

# ---------------------------------------------------------------- elenco
# voice: nome de voz Kokoro ou lista de (voz, peso) para mistura
CAST = {
    'LEO':     dict(name='Léo',        voice='pm_alex', speed=1.00, pitch=0.0),
    'MARINA':  dict(name='Marina',     voice='pf_dora', speed=1.04, pitch=0.0),
    'RAFA':    dict(name='Rafa',       voice=[('pm_alex', 0.4), ('am_puck', 0.6)], speed=1.08, pitch=0.0),
    'CIDA':    dict(name='Dona Cida',  voice=[('pf_dora', 0.5), ('bf_isabella', 0.5)], speed=0.90, pitch=0.0),
    'OSVALDO': dict(name='Seu Osvaldo', voice=[('pm_santa', 0.7), ('em_santa', 0.3)], speed=0.86, pitch=-3.0),
}


def line_id(spk, text, speed_mul=1.0):
    h = hashlib.sha1(f'{spk}|{text}|{speed_mul:.3f}|{CAST[spk]}'.encode()).hexdigest()[:12]
    return f'{spk.lower()}_{h}'


class Builder:
    def __init__(self, durations):
        self.durations = durations      # line_id -> segundos (ou None)
        self.t = 0.0
        self.lines = []                 # falas
        self.sfx = []                   # efeitos sonoros
        self.keys = {}                  # trilhas de animação
        self.scenes = []
        self.requests = []
        self.cur_scene = None

    # -- estrutura
    def scene(self, name, **info):
        if self.scenes:
            self.scenes[-1]['end'] = self.t
        self.cur_scene = dict(name=name, start=self.t, info=info)
        self.scenes.append(self.cur_scene)
        self.chars = info.get('chars', {})

    def end(self):
        self.scenes[-1]['end'] = self.t

    # -- tempo
    def pause(self, s):
        self.t += s

    # -- animação: valor muda a partir de (t+dt) durante 'ease' segundos
    def key(self, name, value, dt=0.0, ease=0.5):
        self.keys.setdefault(name, []).append((self.t + dt, value, ease))

    def sfx_(self, name, dt=0.0, **kw):
        self.sfx.append(dict(name=name, t=self.t + dt, scene=self.cur_scene['name'], **kw))

    def look(self, target, pitch=None, dt=0.0, ease=0.7):
        """target: nome de personagem, ou yaw em graus (com pitch)."""
        if isinstance(target, str):
            self.key('cam_look', ('char', target), dt, ease)
        else:
            self.key('cam_look', ('ang', float(target), float(pitch or 0.0)), dt, ease)

    def move(self, x, z, dt=0.0, ease=1.0, who='cam'):
        self.key('pos:' + who, (float(x), float(z)), dt, ease)

    # -- fala
    def say(self, spk, text, gap=0.35, speed=1.0, sub=True, muffled=False,
            look=True, overlap=0.0, mood=None, laugh=False):
        lid = line_id(spk, text, speed)
        self.requests.append(dict(id=lid, spk=spk, text=text, speed=speed))
        dur = self.durations.get(lid)
        if dur is None:
            dur = 0.075 * len(text) + 0.4
        start = self.t - overlap
        if look and spk in self.chars and spk != 'LEO':
            self.key('cam_look', ('char', spk), dt=-overlap - 0.3, ease=0.75)
        self.lines.append(dict(id=lid, spk=spk, text=text, t=start, dur=dur, sub=sub,
                               muffled=muffled, scene=self.cur_scene['name'], mood=mood,
                               laugh=laugh))
        self.t = start + dur + gap
        return start, dur


def build_timeline(durations):
    b = Builder(durations)
    # Coordenadas do mundo em metros: x = direita, z = frente, y = altura.
    # yaw 0 olha para +z; yaw positivo gira para a direita.

    # ============================================================ CENA 1
    # Apartamento do Léo, 03:07. Chuva lá fora. Só a luz do celular.
    b.scene('apto', chars={'MARINA': (3.25, 1.65), 'RAFA': (3.95, 1.35)},
            title='Apartamento 204  ·  03:07')
    b.key('fade', 1.0, ease=0)
    b.move(0, 0, ease=0)
    b.look(0, -16, ease=0)
    b.key('phone', 1.0, ease=0)
    b.key('phone_msg', 0, ease=0)
    b.key('door', 0.0, ease=0)
    b.key('visible', 0, ease=0)
    b.key('hall_light', 0.0, ease=0)
    b.key('music_tension', 0.35, ease=0)
    b.sfx_('phone_buzz', dt=0.15)
    b.key('fade', 0.0, dt=0.2, ease=1.4)
    b.key('phone_msg', 1, dt=0.35, ease=0)        # "NÃO ABRA A PORTA DO 302."
    b.pause(2.0)
    b.say('LEO', 'Três e sete da manhã... Quem manda uma coisa dessas?', gap=0.7, speed=0.95)
    b.sfx_('phone_buzz')
    b.key('phone_msg', 2, dt=0.2, ease=0)         # "Ele voltou."
    b.pause(1.4)
    b.say('LEO', 'Ele quem?', gap=0.5, speed=0.9)
    b.sfx_('knock_heavy')
    b.sfx_('sting', dt=0.05)
    b.key('music_tension', 1.0, ease=0.3)
    b.key('startle', 1.0, ease=0.08)
    b.key('startle', 0.0, dt=0.25, ease=0.6)
    b.pause(1.2)
    b.key('phone', 0.0, ease=0.6)
    b.look(60, -3, dt=0.1, ease=1.0)
    b.key('walk', 1.0, dt=0.4, ease=0.3)
    b.move(1.85, 1.1, dt=0.4, ease=2.0)
    b.sfx_('steps', dt=0.45, n=4, rate=2.0, surface='wood')
    b.pause(2.5)
    b.key('walk', 0.0, ease=0.3)
    b.say('LEO', 'Quem é?', gap=0.45, speed=0.95)
    b.say('MARINA', 'Léo, abre! Sou eu, a Marina!', muffled=True, look=False, gap=0.4)
    b.sfx_('door_unlock')
    b.sfx_('door_open', dt=0.35)
    b.key('door', 1.0, dt=0.35, ease=1.3)
    b.key('hall_light', 1.0, dt=0.35, ease=0.9)
    b.key('visible', 1, dt=0.3, ease=0)
    b.key('music_tension', 0.0, dt=0.5, ease=2.5)
    b.pause(1.7)
    b.say('MARINA', 'Você recebeu a mensagem também? Do trezentos e dois?', mood='worried')
    b.say('LEO', 'Recebi agora. Achei que era trote.')
    b.say('RAFA', 'Gente, eu também recebi uma mensagem. Mas a minha era um boleto.', gap=0.1, mood='joke')
    b.say('RAFA', 'Rá, rá, rá!', laugh=True, sub=False, gap=0.25, speed=1.1)
    b.say('MARINA', 'Rafa, pelo amor de Deus, agora não!', mood='angry')
    b.say('RAFA', 'Ué! Boleto às três da manhã também é assustador!', mood='joke', gap=0.2)
    b.say('LEO', 'Rá, rá!', laugh=True, sub=False, gap=0.2)
    b.say('LEO', 'Tá, tá. Vamos lá embaixo. O seu Osvaldo tem a chave de tudo.', gap=0.5)
    b.key('walk', 1.0, ease=0.3)
    b.move(2.75, 1.5, ease=1.8)
    b.sfx_('steps', n=3, rate=2.0, surface='wood')
    b.look(72, 0, ease=1.0)
    b.key('fade', 1.0, dt=0.6, ease=0.9)
    b.pause(1.6)
    b.key('walk', 0.0, ease=0)

    # ---------------------------------------------------- cartela de título
    b.scene('titulo')
    b.key('title', 1.0, dt=0.2, ease=1.0)
    b.sfx_('title_hit', dt=0.2)
    b.pause(3.8)
    b.key('title', 0.0, ease=0.8)
    b.pause(1.0)

    # ============================================================ CENA 2
    # Corredor do 3º andar. Luz fluorescente falhando.
    b.scene('corredor', chars={'MARINA': (-0.5, -0.3), 'RAFA': (0.2, -0.05), 'CIDA': (0.9, 1.35)},
            title='Corredor do 3º andar')
    b.move(0.05, -1.7, ease=0)
    b.move(-0.5, -0.3, ease=0, who='MARINA')
    b.move(0.2, -0.05, ease=0, who='RAFA')
    b.look(-3, 0, ease=0)
    b.key('walk', 1.0, ease=0)
    b.key('cida_door', 0.0, ease=0)
    b.key('fade', 0.0, ease=0.9)
    b.move(0.05, 0.0, ease=2.6)
    b.move(-0.5, 1.25, ease=2.6, who='MARINA')
    b.move(0.15, 1.85, ease=2.6, who='RAFA')
    b.key('char_walk', 1.0, ease=0)
    b.sfx_('steps', n=6, rate=2.2, surface='tile')
    b.sfx_('steps', n=6, rate=2.25, surface='tile', dt=0.2, gain=0.5, pan=-0.5)
    b.sfx_('steps', n=6, rate=2.1, surface='tile', dt=0.1, gain=0.5, pan=0.5)
    b.pause(2.7)
    b.key('walk', 0.0, ease=0.4)
    b.key('char_walk', 0.0, ease=0)
    b.sfx_('door_open', dt=0.0, pan=0.6)
    b.key('cida_door', 1.0, dt=0.1, ease=0.9)
    b.look('CIDA', dt=0.2, ease=0.8)
    b.pause(1.0)
    b.say('CIDA', 'Que barulheira é essa? Três da manhã, meu Deus do céu!', mood='angry')
    b.say('MARINA', 'Desculpa, Dona Cida. A senhora sabe quem mora no trezentos e dois?')
    b.say('CIDA', 'Ninguém, minha filha. Ninguém mora lá desde o seu Jair.', mood='scared', gap=0.5)
    b.say('RAFA', 'E quem é seu Jair?')
    b.say('CIDA', 'Um homem que sumiu sem dizer tchau. Deixou até a novela ligada.', mood='scared')
    b.say('RAFA', 'Sair no meio da novela? Isso é crime, viu!', mood='joke')
    b.say('CIDA', 'Não brinca com isso, menino! Toda noite eu escuto passos lá dentro.', mood='angry', gap=0.3)
    b.sfx_('ghost_steps', dt=0.2, n=4)
    b.key('flicker_hard', 1.0, dt=0.5, ease=0)
    b.sfx_('light_buzz_off', dt=0.5)
    b.key('flicker_hard', 0.0, dt=1.7, ease=0)
    b.key('gaze_pt', (-1.0, 1.6, 2.85), dt=0.35, ease=0)     # porta do 302
    b.key('music_tension', 0.8, dt=0.3, ease=0.5)
    b.look(-24, 2, dt=0.35, ease=0.8)
    b.pause(2.5)
    b.say('LEO', 'Vocês ouviram isso?', speed=0.95, look=False)
    b.key('gaze_pt', None, ease=0)
    b.say('MARINA', 'Ouvi. E eu vou descobrir o que tem lá.', mood='brave')
    b.say('CIDA', 'Então eu vou junto. Alguém precisa rezar por vocês.', mood='scared', gap=0.6)
    b.key('fade', 1.0, ease=0.8)
    b.key('music_tension', 0.0, ease=1.0)
    b.pause(1.1)

    # ============================================================ CENA 3
    # Portaria. Seu Osvaldo atrás do balcão, monitores, quadro de chaves.
    b.scene('portaria', chars={'OSVALDO': (0.0, 2.55), 'MARINA': (-0.95, 1.25), 'RAFA': (1.05, 1.45),
                               'CIDA': (-1.95, 1.35)}, title='Portaria  ·  03:19')
    b.move(0, -0.6, ease=0)
    b.look(-12, 0, ease=0)
    b.key('fade', 0.0, ease=0.9)
    b.key('key_on_desk', 0.0, ease=0)
    b.key('key_hand', 0.0, ease=0)
    b.key('osv_reach', 0.0, ease=0)
    b.key('walk', 1.0, ease=0)
    b.move(0, 0, ease=1.2)
    b.sfx_('steps', n=3, rate=2.0, surface='tile')
    b.pause(1.2)
    b.key('walk', 0.0, ease=0.3)
    b.pause(0.2)
    b.say('OSVALDO', 'Boa noite. Ou bom dia... depende do ponto de vista.', mood='calm')
    b.say('LEO', 'Seu Osvaldo, alguém mandou mensagem pra gente falando do trezentos e dois.', gap=0.9)
    b.say('OSVALDO', 'A chave do trezentos e dois está comigo há quinze anos. Eu nunca usei.', mood='calm', gap=0.2)
    b.key('osv_reach', 1.0, ease=0.6)
    b.sfx_('keys_jingle', dt=0.4)
    b.key('osv_reach', 0.0, dt=0.9, ease=0.6)
    b.key('key_on_desk', 1.0, dt=1.2, ease=0)
    b.sfx_('key_drop', dt=1.25)
    b.look(0, -20, dt=1.2, ease=0.7)
    b.pause(2.1)
    b.key('key_hand', 1.0, ease=0.8)
    b.key('key_on_desk', 0.0, dt=0.45, ease=0)
    b.sfx_('keys_jingle', dt=0.5, gain=0.5)
    b.pause(1.1)
    b.look(0, -4, ease=0.8)
    b.say('LEO', 'Então por que ela está quente, seu Osvaldo?', speed=0.92, gap=1.2, look=False)
    b.key('music_tension', 1.0, dt=-1.0, ease=1.0)
    b.say('OSVALDO', 'Porque alguém devolveu ela hoje à noite.', mood='serious', gap=0.4)
    b.say('CIDA', 'Credo! Eu falei! Eu falei!', mood='scared')
    b.say('MARINA', 'Quem devolveu?', mood='worried', gap=0.6)
    b.say('OSVALDO', 'Abre a porta... e você vai saber.', mood='serious', gap=0.8)
    b.key('key_hand', 0.0, ease=0.6)
    b.key('fade', 1.0, ease=0.9)
    b.pause(1.2)

    # ============================================================ CENA 4
    # De volta ao corredor, diante da porta 302 (parede esquerda, x = -1).
    b.scene('porta302', chars={'MARINA': (-0.45, 1.95), 'RAFA': (-0.4, 3.85), 'CIDA': (0.35, 4.3)},
            title='Porta do 302')
    b.move(0.35, 2.85, ease=0)
    b.look(-90, 0, ease=0)
    b.key('fade', 0.0, ease=1.0)
    b.key('key_hand', 0.0, ease=0)
    b.key('door302', 0.0, ease=0)
    b.key('music_tension', 0.7, ease=2.0)
    b.sfx_('steps', n=2, rate=1.6, surface='tile')
    b.pause(1.4)
    b.say('RAFA', 'Dona Cida, se acontecer alguma coisa, a senhora vai na frente.', mood='scared')
    b.say('CIDA', 'Eu? Eu tenho setenta e três anos, menino!', mood='angry')
    b.say('RAFA', 'Justamente! A senhora já viveu bastante!', mood='joke', gap=0.1)
    b.say('MARINA', 'Rá, rá, rá!', laugh=True, sub=False, gap=0.1)
    b.say('CIDA', 'Atrevido!', mood='angry', gap=0.6)
    b.say('MARINA', 'Léo... abre.', speed=0.9, mood='serious', gap=0.5)
    b.look(-90, -6, ease=0.8)
    b.key('key_hand', 1.0, ease=0.7)
    b.key('music_tension', 1.0, ease=1.0)
    b.sfx_('key_lock', dt=0.8)
    b.pause(1.8)
    b.sfx_('door_creak_long', dt=0.1)
    b.key('door302', 1.0, dt=0.1, ease=3.2)
    b.key('key_hand', 0.0, dt=0.6, ease=0.8)
    b.pause(2.6)
    b.key('walk', 1.0, ease=0.4)
    b.move(-0.6, 2.85, ease=2.0)
    b.sfx_('steps', n=3, rate=1.4, surface='wood')
    b.key('fade', 1.0, dt=1.0, ease=0.8)
    b.pause(2.0)
    b.key('walk', 0.0, ease=0)

    # ============================================================ CENA 5
    # Dentro do 302. Tudo parado no tempo. Um bolo, uma vela acesa, um envelope.
    b.scene('dentro302', chars={'MARINA': (-0.95, 1.15), 'RAFA': (1.15, 1.35), 'CIDA': (2.0, 1.45),
                                'OSVALDO': (-2.35, 0.75)}, title='Apartamento 302')
    b.move(0, 0, ease=0)
    b.look(0, -14, ease=0)
    b.key('lamp', 0.0, ease=0)
    b.key('visible', 0, ease=0)
    b.key('osv_visible', 0, ease=0)
    b.key('letter', 0.0, ease=0)
    b.key('fade', 0.0, ease=1.2)
    b.sfx_('switch_click', dt=1.4)
    b.key('lamp', 1.0, dt=1.45, ease=0.25)
    b.key('visible', 1, dt=1.4, ease=0)
    b.pause(2.6)
    b.say('MARINA', 'Tem uma vela acesa... Alguém esteve aqui agora.', mood='scared', gap=0.5)
    b.look(0, -24, ease=0.9)
    b.pause(0.6)
    b.say('LEO', 'Tem um envelope. Com o meu nome.', speed=0.92, gap=0.4)
    b.key('letter', 1.0, ease=1.0)
    b.sfx_('paper', dt=0.2)
    b.sfx_('paper', dt=1.0, gain=0.7)
    b.look(0, -8, ease=0.8)
    b.pause(1.6)
    b.key('music_tension', 0.0, ease=2.0)
    b.say('LEO', 'Léo. Se você abriu essa porta, é porque é curioso igual ao seu pai.', speed=0.9, gap=0.5)
    b.say('LEO', 'Este apartamento agora é seu. Assinado... Jair.', speed=0.88, gap=0.9)
    b.key('letter', 0.0, ease=0.8)
    b.look('MARINA', dt=0.2, ease=0.8)
    b.say('MARINA', 'Jair...? Léo, o pai se chamava Jair.', mood='shock', gap=0.5)
    b.say('LEO', 'O pai sumiu quando a gente era criança...', speed=0.92, gap=0.6)
    b.key('osv_visible', 1, ease=0)
    b.sfx_('steps', n=3, rate=1.5, surface='wood', pan=-0.8, gain=0.6)
    b.pause(0.6)
    b.say('OSVALDO', 'Ele nunca sumiu de verdade. Morou aqui, do lado de vocês.', mood='calm', gap=0.3)
    b.key('music_emotion', 1.0, dt=-2.0, ease=3.0)
    b.say('OSVALDO', 'E me pediu pra mandar aquela mensagem.', mood='calm', gap=0.5)
    b.say('LEO', 'Foi o senhor? Mas dizendo pra não abrir?', gap=0.5)
    b.say('OSVALDO', 'Seu pai dizia: se mandar o Léo não abrir, ele abre na hora.', mood='smile', gap=0.6)
    b.say('MARINA', 'Isso é a sua cara, Léo.', mood='cry_laugh', gap=0.9)
    b.say('CIDA', 'Bom... já que o apartamento é seu, meu querido...', mood='smile', gap=0.25)
    b.say('CIDA', 'o condomínio está atrasado há quinze anos.', mood='smile', gap=0.25)
    b.key('music_emotion', 0.0, ease=1.0)
    b.say('RAFA', 'Ó o boleto aí! Eu falei que era boleto!', mood='joke', gap=0.05)
    b.say('RAFA', 'Rá, rá, rá, rá!', laugh=True, sub=False, gap=0.0, speed=1.1)
    b.say('MARINA', 'Rá, rá, rá!', laugh=True, sub=False, overlap=0.6, look=False, gap=0.0)
    b.say('LEO', 'Rá, rá!', laugh=True, sub=False, overlap=0.4, gap=0.6)
    # o celular vibra de novo
    b.sfx_('phone_buzz')
    b.key('phone_msg', 3, ease=0)               # "Agora não abra o 303."
    b.key('phone', 1.0, dt=0.3, ease=0.6)
    b.look(-20, -16, dt=0.3, ease=0.6)
    b.key('music_tension', 1.0, dt=0.3, ease=0.5)
    b.pause(2.6)
    b.key('phone', 0.0, ease=0.5)
    b.look('OSVALDO', ease=0.8)
    b.say('LEO', 'Seu Osvaldo... essa também foi o senhor?', speed=0.92, gap=0.9, look=False)
    b.say('OSVALDO', 'Não, Léo. Essa não fui eu.', mood='serious', speed=0.92, gap=0.4)
    b.sfx_('knock_wall', dt=0.2)
    b.key('gaze_pt', (3.0, 1.5, 1.2), dt=0.3, ease=0)
    b.look(88, 0, dt=0.45, ease=0.5)
    b.key('startle', 1.0, dt=0.3, ease=0.08)
    b.key('startle', 0.0, dt=0.6, ease=0.6)
    b.pause(1.7)
    b.sfx_('sting', dt=0.0)
    b.key('fade', 1.0, ease=0.05)
    b.pause(0.6)

    b.scene('fim')
    b.key('end_title', 1.0, dt=0.3, ease=1.0)
    b.pause(4.2)
    b.key('end_title', 0.0, ease=1.0)
    b.pause(1.2)
    b.end()

    return dict(lines=b.lines, sfx=b.sfx, keys=b.keys, scenes=b.scenes,
                requests=b.requests, duration=b.t)


PHONE_MSGS = [
    None,
    ('Número desconhecido', 'NÃO ABRA A PORTA DO 302.', '03:07'),
    ('Número desconhecido', 'Ele voltou.', '03:07'),
    ('Número desconhecido', 'Agora não abra o 303.', '03:41'),
]
