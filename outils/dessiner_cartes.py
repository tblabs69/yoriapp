"""Dessine les cartes d'inspiration de Yori (SVG, 600 x 960, sans texte : le nom est ajouté par l'app).

    python outils/dessiner_cartes.py

Écrit v2/assets/cartes/<id>.svg et v2/assets/cartes/dos.svg.
"""
import math
import random
import zlib
from pathlib import Path

SORTIE = Path(__file__).parent.parent / "v2" / "assets" / "cartes"
SORTIE.mkdir(parents=True, exist_ok=True)

OR, OR2, CREME, SAKURA, TERRE, SAUGE = "#E9C77B", "#C4934A", "#FBF0DC", "#EBA9B3", "#D98262", "#9DB99A"
R = random.Random()


def p(x):
    return f"{x:.1f}"


def pol(cx, cy, r, a):
    a = math.radians(a)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def trait(d, c=OR, w=3, f="none", o=1):
    return f'<path d="{d}" fill="{f}" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="{o}"/>'


def plein(d, f, o=1):
    return f'<path d="{d}" fill="{f}" opacity="{o}"/>'


def rond(x, y, r, f="none", c=None, w=3, o=1):
    s = f' stroke="{c}" stroke-width="{w}"' if c else ""
    return f'<circle cx="{p(x)}" cy="{p(y)}" r="{p(r)}" fill="{f}"{s} opacity="{o}"/>'


def etoile(x, y, r, f=OR, n=4, creux=0.2, rot=-90, o=1):
    pts = []
    for i in range(n * 2):
        a, b = pol(x, y, r if i % 2 == 0 else r * creux, rot + i * 180 / n)
        pts.append(f"{p(a)},{p(b)}")
    return f'<polygon points="{" ".join(pts)}" fill="{f}" opacity="{o}"/>'


def lueur(x, y, r, c=OR, o=0.6):
    i = f"l{zlib.crc32(repr((x, y, r, c)).encode())}"
    return (f'<radialGradient id="{i}"><stop offset="0" stop-color="{c}" stop-opacity="{o}"/><stop offset=".45" stop-color="{c}" stop-opacity="{o * .32:.2f}"/>'
            f'<stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient><circle cx="{p(x)}" cy="{p(y)}" r="{p(r)}" fill="url(#{i})"/>')


def rayons(cx, cy, r1, r2, n, c=OR, w=2.5, rot=0, alterne=0.6, o=0.9):
    s = ""
    for i in range(n):
        a = rot + i * 360 / n
        x1, y1 = pol(cx, cy, r1, a)
        x2, y2 = pol(cx, cy, r2 if i % 2 == 0 else r1 + (r2 - r1) * alterne, a)
        s += trait(f"M{p(x1)} {p(y1)}L{p(x2)} {p(y2)}", c, w, o=o)
    return s


def fleur(x, y, r, f=SAKURA, coeur=OR, n=5, rot=-90, contour=OR2):
    s = ""
    for i in range(n):
        a = rot + i * 360 / n
        cx, cy = pol(x, y, r * 0.56, a)
        s += f'<ellipse cx="{p(cx)}" cy="{p(cy)}" rx="{p(r * .5)}" ry="{p(r * .34)}" transform="rotate({p(a)} {p(cx)} {p(cy)})" fill="{f}" stroke="{contour}" stroke-width="{max(1.2, r * .05):.1f}"/>'
    return s + rond(x, y, r * 0.22, coeur)


def feuille(x, y, l, a, f=SAUGE, nerv=True):
    x2, y2 = pol(x, y, l, a)
    c1, c2 = pol(x, y, l * 0.55, a - 32), pol(x, y, l * 0.55, a + 32)
    s = f'<path d="M{p(x)} {p(y)}Q{p(c1[0])} {p(c1[1])} {p(x2)} {p(y2)}Q{p(c2[0])} {p(c2[1])} {p(x)} {p(y)}Z" fill="{f}" stroke="{OR2}" stroke-width="1.6"/>'
    if nerv:
        m = pol(x, y, l * 0.78, a)
        s += trait(f"M{p(x)} {p(y)}L{p(m[0])} {p(m[1])}", OR2, 1.3, o=0.8)
    return s


def rameau(x, y, a, l, n=5, courbe=20, f=SAUGE, taille=30):
    """Une tige courbe avec des feuilles en alternance."""
    pts, cx, cy, ang = [(x, y)], x, y, a
    for _ in range(n):
        ang += courbe / n
        cx, cy = pol(cx, cy, l / n, ang)
        pts.append((cx, cy))
    s = trait("M" + "L".join(f"{p(a_)} {p(b)}" for a_, b in pts), OR2, 2.6)
    ang = a
    for i, (px, py) in enumerate(pts[1:], 1):
        ang += courbe / n
        t = taille * (1 - 0.35 * i / n)
        s += feuille(px, py, t, ang - 48, f) + feuille(px, py, t, ang + 48, f)
    return s + feuille(pts[-1][0], pts[-1][1], taille * 0.7, ang, f)


def croissant(cx, cy, r, ouverture=0.62, f=OR, rot=0):
    """Croissant plein, ouvert vers la droite."""
    d = f"M{p(cx)} {p(cy - r)}A{p(r)} {p(r)} 0 1 0 {p(cx)} {p(cy + r)}A{p(r / ouverture * .74)} {p(r / ouverture * .74)} 0 0 1 {p(cx)} {p(cy - r)}Z"
    return f'<path d="{d}" fill="{f}" transform="rotate({rot} {cx} {cy})"/>'


def ciel(n, y1=130, y2=560, c=CREME):
    s = ""
    for _ in range(n):
        x, y = R.uniform(105, 495), R.uniform(y1, y2)
        s += rond(x, y, R.uniform(1, 2.6), c, o=round(R.uniform(0.35, 0.9), 2))
    return s


ARCHE = "M92 786V352C92 212 180 118 300 118S508 212 508 352V786Z"


def cadre(fond1, fond2, dedans1, dedans2, dessin, dos=False):
    coins = ""
    for sx, sy, tx, ty in ((1, 1, 0, 0), (-1, 1, 600, 0), (1, -1, 0, 960), (-1, -1, 600, 960)):
        coins += (f'<g transform="translate({tx} {ty}) scale({sx} {sy})">' + trait("M46 112C46 70 70 46 112 46", OR, 2.4) + trait("M58 128C62 92 92 62 128 58", OR2, 1.6)
                  + rond(66, 66, 5.5, OR) + feuille(72, 72, 34, 45, "none", False) + "</g>")
    grain = "".join(rond(R.uniform(8, 592), R.uniform(8, 952), R.uniform(.5, 1.3), CREME if i % 2 else "#000", o=round(R.uniform(.05, .16), 2)) for i in range(130))
    bas = "" if dos else (
        etoile(92, 846, 11) + etoile(508, 846, 11))
    milieu = dessin if dos else (
        f'<path d="{ARCHE}" fill="url(#in)"/><g clip-path="url(#arche)">{dessin}</g>'
        + trait(ARCHE, OR, 5) + trait("M106 772V352C106 222 190 132 300 132S494 222 494 352V772Z", OR2, 1.6))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="960" viewBox="0 0 600 960">'
            f'<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{fond1}"/><stop offset="1" stop-color="{fond2}"/></linearGradient>'
            f'<linearGradient id="in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{dedans1}"/><stop offset="1" stop-color="{dedans2}"/></linearGradient>'
            f'<clipPath id="arche"><path d="{ARCHE}"/></clipPath></defs>'
            f'<rect width="600" height="960" rx="38" fill="url(#bg)"/>'
            f'<rect x="20" y="20" width="560" height="920" rx="26" fill="none" stroke="{OR}" stroke-width="3.5"/>'
            f'<rect x="31" y="31" width="538" height="898" rx="18" fill="none" stroke="{OR2}" stroke-width="1.5"/>'
            f'{coins}{milieu}{bas}{grain}</svg>')


# ---------- les douze cartes ----------
def la_lune():
    s = lueur(300, 400, 260, OR, .42) + ciel(46) + rond(300, 400, 176, "none", OR2, 1.6, .8)
    for i in range(36):
        x, y = pol(300, 400, 190, i * 10)
        s += rond(x, y, 2.6 if i % 3 else 5, OR, o=.9)
    s += croissant(318, 400, 138)
    for i, a in enumerate(range(112, 262, 25)):
        x, y = pol(318, 400, 138, a)
        s += feuille(x, y, 40, a + 35) + feuille(x, y, 36, a - 40)
    for i, a in enumerate(range(112, 262, 25)):
        x, y = pol(318, 400, 138, a)
        s += fleur(x, y, 34 if i % 2 == 0 else 24, (SAKURA, CREME, TERRE)[i % 3], rot=a)
    s += etoile(388, 372, 30) + etoile(352, 452, 15) + etoile(438, 300, 17) + etoile(430, 478, 12, CREME)
    s += plein("M80 800V690C150 640 220 668 300 694S450 660 520 640V800Z", "#151A33") + plein("M80 800V738C170 700 260 742 340 736S470 706 520 716V800Z", "#0E1226")
    return s + rameau(150, 770, -80, 120, 4, 26) + rameau(450, 770, -100, 120, 4, -26) + fleur(300, 742, 30, CREME)


def la_cle():
    s = lueur(300, 430, 290, OR, .38) + rayons(300, 300, 138, 190, 32, OR2, 2.2) + ciel(20)
    s += trait("M300 372V690", OR2, 22) + trait("M300 372V690", OR, 14)
    for y in (392, 412, 590):
        s += f'<rect x="276" y="{y}" width="48" height="11" rx="5" fill="{OR}" stroke="{OR2}" stroke-width="2"/>'
    s += f'<path d="M307 626H372V650H352V662H372V690H307Z" fill="{OR}" stroke="{OR2}" stroke-width="3" stroke-linejoin="round"/>' + rond(300, 700, 13, OR, OR2, 3)
    for a in (-90, 180, 0):
        x, y = pol(300, 300, 62, a)
        s += rond(x, y, 46, "none", OR2, 18) + rond(x, y, 46, "none", OR, 11)
    s += rond(300, 300, 44, "#3A2340", OR, 7) + fleur(300, 300, 36)
    s += trait("M300 470C216 500 218 560 300 574S382 640 300 662", SAUGE, 5)
    for x, y, a in ((244, 496, 200), (232, 534, 160), (268, 572, 130), (352, 596, 20), (362, 626, -20)):
        s += feuille(x, y, 44, a)
    s += fleur(228, 516, 26, CREME) + fleur(370, 612, 24, SAKURA)
    return s + etoile(170, 470, 20) + etoile(436, 440, 24) + etoile(176, 650, 14, CREME) + etoile(440, 560, 12, CREME)


def le_jardin():
    s = lueur(300, 430, 250, "#F6D79A", .75) + rond(300, 430, 96, "#F3CF8A", OR, 4) + rayons(300, 430, 112, 168, 28, OR, 2.8)
    s += plein("M80 800V600C180 548 270 592 330 588S470 560 520 572V800Z", "#2F5647") + plein("M80 800V668C190 628 300 676 380 660S480 640 520 646V800Z", "#23443A")
    tiges = [(150, 520, 34, SAKURA, 5), (206, 452, 42, CREME, 8), (262, 560, 28, TERRE, 5), (314, 500, 38, SAKURA, 6), (372, 440, 44, "#F0B77C", 8), (428, 530, 34, CREME, 5), (468, 600, 26, SAKURA, 5), (128, 620, 24, TERRE, 5)]
    for x, y, r, c, n in tiges:
        bas = 780
        s += trait(f"M{x} {y}C{x + 14} {y + 90} {x - 12} {bas - 90} {x + 4} {bas}", SAUGE, 4.5)
        s += feuille(x + 4, y + (bas - y) * .42, 46, -35) + feuille(x, y + (bas - y) * .62, 46, 215)
        s += fleur(x, y, r, c, OR, n)
    for x, y in ((180, 300), (430, 320)):
        s += trait(f"M{x - 16} {y - 6}Q{x - 8} {y - 16} {x} {y}Q{x + 8} {y - 16} {x + 16} {y - 6}", CREME, 3)
    return s


def la_luciole():
    s = lueur(300, 420, 280, "#F6E29A", .6) + ciel(26, 130, 420)
    for x, w in ((112, 34), (168, 20), (488, 36), (436, 18)):
        s += plein(f"M{x - w / 2} 800L{x - w / 3} 130H{x + w / 3}L{x + w / 2} 800Z", "#10241F")
    for x, y, a in ((124, 300, -30), (170, 380, -25), (474, 290, 210), (430, 400, 205), (126, 460, -20), (474, 470, 200)):
        s += rameau(x, y, a, 70, 3, 20, "#2C5145", 26)
    s += f'<g transform="rotate(-16 300 420)"><ellipse cx="236" cy="372" rx="76" ry="32" transform="rotate(28 236 372)" fill="{CREME}" fill-opacity=".34" stroke="{OR}" stroke-width="3"/><ellipse cx="364" cy="372" rx="76" ry="32" transform="rotate(-28 364 372)" fill="{CREME}" fill-opacity=".34" stroke="{OR}" stroke-width="3"/>'
    s += lueur(300, 470, 120, "#FFF2B8", 1) + f'<ellipse cx="300" cy="462" rx="27" ry="50" fill="#FFE99A" stroke="{OR}" stroke-width="3"/>' + trait("M276 448H324M275 470H325M281 490H319", OR2, 2.4)
    s += f'<ellipse cx="300" cy="392" rx="25" ry="33" fill="#7A4A34" stroke="{OR}" stroke-width="3"/>' + rond(300, 348, 18, "#4E2E24", OR, 3) + trait("M292 332C284 312 270 306 258 310M308 332C316 312 330 306 342 310", OR, 3) + "</g>"
    s += plein("M80 800V716C180 684 260 722 340 714S470 690 520 700V800Z", "#0B1B17")
    for i in range(17):
        x = 100 + i * 25
        s += trait(f"M{x} 786Q{x + R.uniform(-14, 14):.0f} {730 + (i % 3) * 8} {x + R.uniform(-22, 22):.0f} {690 + (i * 17) % 46}", "#3E6A58", 3.4)
    for x, y, r in ((190, 560, 10), (420, 590, 13), (250, 640, 8), (372, 660, 9), (206, 250, 9), (392, 236, 11)):
        s += lueur(x, y, r * 4.2, "#FFE99A", .9) + rond(x, y, r * .42, "#FFF6CF")
    return s


def la_maree():
    s = ciel(40, 130, 420) + lueur(300, 290, 190, CREME, .5) + rond(300, 290, 82, "#F7E3B4", OR, 4) + rond(274, 270, 13, "#E9CC8E") + rond(322, 312, 18, "#E9CC8E") + rond(318, 258, 8, "#E9CC8E")
    for a in range(0, 360, 30):
        x, y = pol(300, 290, 112, a)
        s += etoile(x, y, 8 if a % 60 else 13)
    for rang, (y, c) in enumerate(((470, "#4F8194"), (530, "#3B6A80"), (590, "#2C5469"), (650, "#203F53"), (710, "#16303F"))):
        dec = 0 if rang % 2 else -52
        for k in range(6):
            cx = 100 + dec + k * 104
            s += rond(cx, y + 56, 60, c, OR, 2.6) + rond(cx, y + 56, 43, "none", CREME, 1.8, .75) + rond(cx, y + 56, 27, "none", OR, 1.8, .85) + rond(cx, y + 56, 11, CREME, o=.8)
    for x, y in ((170, 440), (236, 426), (366, 428), (438, 444)):
        s += rond(x, y, 4, CREME, o=.8)
    for i, l in enumerate((58, 38, 46, 24, 30)):  # le reflet de la lune, en traits qui rétrécissent
        s += trait(f"M{300 - l / 2} {474 + i * 17}h{l}", "#F7E3B4", 4, o=round(.95 - i * .13, 2))
    return s


def le_miroir():
    s = lueur(300, 370, 280, SAKURA, .45) + ciel(18)
    s += trait("M300 552V704", OR2, 30) + trait("M300 552V704", OR, 20) + rond(300, 712, 22, OR, OR2, 4) + rond(300, 606, 17, OR, OR2, 3)
    for i in range(22):
        a = i * 360 / 22
        x, y = 300 + 146 * math.cos(math.radians(a)), 370 + 192 * math.sin(math.radians(a))
        s += rond(x, y, 12, OR, OR2, 2)
    s += f'<ellipse cx="300" cy="370" rx="136" ry="182" fill="{OR}" stroke="{OR2}" stroke-width="4"/><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F9E6E4"/><stop offset=".5" stop-color="#C9A9C4"/><stop offset="1" stop-color="#7C6A9E"/></linearGradient><ellipse cx="300" cy="370" rx="112" ry="158" fill="url(#gl)" stroke="{OR2}" stroke-width="3"/>'
    s += trait("M232 330L282 252M236 388L322 254", "#FFFFFF", 9, o=.5) + etoile(330, 398, 46, "#FFF8E8") + etoile(268, 456, 18, "#FFF8E8") + etoile(358, 318, 14, "#FFF8E8")
    s += rameau(300, 566, 196, 170, 5, 60) + rameau(300, 566, -16, 170, 5, -60)
    for x, y, r, c in ((300, 552, 46, SAKURA), (238, 566, 32, CREME), (362, 566, 32, CREME), (190, 536, 24, TERRE), (410, 536, 24, TERRE)):
        s += fleur(x, y, r, c)
    return s + fleur(300, 178, 34, CREME) + feuille(272, 184, 44, 195) + feuille(328, 184, 44, -15)


def la_bougie():
    s = lueur(300, 330, 290, "#FFD890", .75) + rayons(300, 318, 112, 176, 28, OR, 2.6)
    s += f'<path d="M300 214C350 286 350 336 300 370C250 336 250 286 300 214Z" fill="#F6B15C" stroke="{OR}" stroke-width="4"/><path d="M300 272C326 310 324 340 300 358C276 340 274 310 300 272Z" fill="#FFF3CF"/>' + trait("M300 352V394", "#5A3426", 5)
    s += f'<path d="M246 400Q300 380 354 400V652H246Z" fill="{CREME}" stroke="{OR2}" stroke-width="3.5"/>' + plein("M246 400Q300 380 354 400V420C354 470 336 474 334 440C332 418 316 424 314 452C312 500 290 498 288 452C286 424 270 428 268 462C266 486 246 480 246 440Z", "#FFFFFF", .9)
    s += f'<ellipse cx="300" cy="656" rx="118" ry="24" fill="{OR}" stroke="{OR2}" stroke-width="4"/><path d="M190 660C200 716 400 716 410 660" fill="{OR}" stroke="{OR2}" stroke-width="4"/>' + rond(424, 664, 24, "none", OR, 10)
    s += rameau(212, 690, 196, 110, 4, 70) + rameau(388, 706, -10, 100, 4, -70)
    s += fleur(230, 690, 36, SAKURA) + fleur(290, 712, 28, TERRE) + fleur(350, 700, 32, SAKURA)
    return s + etoile(150, 450, 18) + etoile(452, 470, 22) + etoile(172, 560, 12, CREME) + etoile(430, 570, 13, CREME)


def la_constellation():
    s = ciel(90) + lueur(300, 370, 250, "#9FB4E8", .4)
    for r in (206, 178):
        s += f'<circle cx="300" cy="376" r="{r}" fill="none" stroke="{OR2}" stroke-width="1.8" stroke-dasharray="{"2 9" if r == 178 else "none"}"/>'
    for i in range(24):
        a = i * 15
        x1, y1 = pol(300, 376, 206, a)
        x2, y2 = pol(300, 376, 218 if i % 2 else 226, a)
        s += trait(f"M{p(x1)} {p(y1)}L{p(x2)} {p(y2)}", OR, 2.4)
    pts = [(300, 512), (214, 428), (186, 342), (226, 274), (300, 322), (374, 274), (414, 342), (386, 428)]
    s += trait("M" + "L".join(f"{x} {y}" for x, y in pts) + "Z", CREME, 3) + trait("M300 322L300 512M186 342L300 322L414 342", CREME, 1.6, o=.5)
    for i, (x, y) in enumerate(pts):
        s += lueur(x, y, 36, OR, .8) + etoile(x, y, 25 if i % 2 == 0 else 18, OR if i % 2 == 0 else CREME)
    s += plein("M80 800V668C170 610 250 676 330 650S470 606 520 626V800Z", "#1C2550") + plein("M80 800V728C190 684 290 740 380 716S480 700 520 706V800Z", "#11183A")
    s += f'<path d="M372 700V662L402 636L432 662V700Z" fill="#2B1E33" stroke="{OR2}" stroke-width="2.5"/><rect x="391" y="668" width="22" height="22" rx="3" fill="#FFE39A"/>'
    for x, h in ((150, 84), (182, 62), (466, 70)):
        s += plein(f"M{x} {726 - h}L{x + 20} 736H{x - 20}Z", "#0B1130")
    return s


def la_tasse():
    s = lueur(300, 350, 260, "#FFDDB0", .5) + ciel(20)
    s += trait("M236 436C196 384 276 352 238 296M300 426C256 360 344 322 300 240M364 436C324 384 404 352 366 296", CREME, 7, o=.82)
    s += croissant(306, 206, 32) + etoile(228, 256, 18) + etoile(376, 250, 22) + etoile(424, 330, 12, CREME) + etoile(176, 342, 13, CREME)
    s += f'<ellipse cx="300" cy="676" rx="180" ry="34" fill="{OR}" stroke="{OR2}" stroke-width="4"/><ellipse cx="300" cy="668" rx="134" ry="20" fill="{OR2}" opacity=".6"/>'
    s += trait("M430 520C506 504 510 608 414 606", OR2, 25) + trait("M430 520C506 504 510 608 414 606", CREME, 16)
    s += f'<path d="M160 476H440C440 590 396 664 300 664S160 590 160 476Z" fill="{CREME}" stroke="{OR2}" stroke-width="4"/><ellipse cx="300" cy="476" rx="140" ry="32" fill="#8A4F34" stroke="{OR}" stroke-width="6"/>'
    s += trait("M262 474C276 458 300 464 300 480C300 464 324 458 338 474C342 488 318 494 300 500C282 494 258 488 262 474Z", "#F3D9B8", 3, "#E9C49A")
    s += rameau(206, 572, -20, 80, 3, 20, SAUGE, 24) + rameau(394, 572, 200, 80, 3, -20, SAUGE, 24) + fleur(300, 570, 44, SAKURA) + fleur(236, 560, 22, TERRE) + fleur(364, 560, 22, TERRE)
    return s + fleur(170, 716, 28, SAKURA) + feuille(196, 722, 42, 10) + fleur(424, 722, 24, CREME) + feuille(400, 728, 40, 172)


def le_papillon():
    s = lueur(300, 410, 280, "#C9A7E8", .5) + ciel(34)
    for sx in (1, -1):
        s += f'<g transform="translate(300 0) scale({sx} 1) translate(-300 0)">'
        s += f'<path d="M312 400C340 270 470 214 490 296C506 372 420 448 314 434Z" fill="{TERRE}" stroke="{OR}" stroke-width="5"/><path d="M328 396C356 310 440 264 456 312C466 362 406 414 328 420Z" fill="#F0B77C" stroke="{OR2}" stroke-width="2.5"/>'
        s += f'<path d="M312 436C410 432 466 500 430 572C396 630 324 560 310 462Z" fill="{SAKURA}" stroke="{OR}" stroke-width="5"/><path d="M328 458C390 460 424 510 402 552C378 586 336 530 328 458Z" fill="{CREME}" stroke="{OR2}" stroke-width="2.5"/>'
        s += rond(418, 324, 19, "#5B3A66", OR, 3) + rond(418, 324, 7, CREME) + rond(382, 528, 14, "#5B3A66", OR, 3)
        for x, y in ((478, 284), (488, 318), (476, 352), (452, 386), (440, 540), (424, 578)):
            s += rond(x, y, 5, CREME)
        s += trait("M306 372C316 320 346 292 372 296", OR, 3.4) + rond(374, 296, 6, OR) + "</g>"
    s += f'<ellipse cx="300" cy="452" rx="15" ry="88" fill="#4B2E3F" stroke="{OR}" stroke-width="3.5"/>' + rond(300, 362, 17, "#4B2E3F", OR, 3.5) + trait("M287 430H313M286 454H314M287 478H313M290 502H310", OR2, 2.4)
    for i, x in enumerate((180, 240, 300, 360, 420)):
        y = (232, 204, 194, 204, 232)[i]
        s += rond(x, y, 19, "#3A2340", OR, 2.4)
        s += (croissant(x, y, 19, .62, OR, 180), plein(f"M{x} {y - 19}A19 19 0 0 1 {x} {y + 19}Z", OR), rond(x, y, 19, OR), plein(f"M{x} {y - 19}A19 19 0 0 0 {x} {y + 19}Z", OR), croissant(x, y, 19))[i]
    return s + rameau(300, 776, 206, 170, 5, 36) + rameau(300, 776, -26, 170, 5, -36) + fleur(300, 738, 42, SAKURA) + fleur(232, 728, 26, CREME) + fleur(368, 728, 26, CREME)


def la_lettre():
    s = lueur(300, 450, 290, "#FFD9B8", .5) + rayons(300, 470, 208, 262, 36, OR2, 2.2) + ciel(16)
    s += f'<path d="M128 470L300 340L472 470V650H128Z" fill="#E8C4A0" stroke="{OR2}" stroke-width="4" stroke-linejoin="round"/>'
    s += f'<rect x="168" y="262" width="264" height="310" rx="8" fill="#FFF8EA" stroke="{OR2}" stroke-width="3"/>'
    for i, l in enumerate((150, 196, 176, 190)):
        s += trait(f"M202 {322 + i * 30}h{l}", "#C9AE92", 4)
    s += fleur(300, 290, 20, SAKURA)
    s += f'<path d="M128 470L290 586Q300 593 310 586L472 470V660Q472 672 460 672H140Q128 672 128 660Z" fill="#F6E2C8" stroke="{OR2}" stroke-width="4" stroke-linejoin="round"/>' + trait("M134 666L262 566M466 666L338 566", OR2, 2.6)
    pts = []
    for i in range(48):
        a = i * 7.5
        pts.append("%s,%s" % tuple(p(v) for v in pol(300, 590, 45 + 2.8 * math.sin(math.radians(a * 12)), a)))
    s += f'<polygon points="{" ".join(pts)}" fill="#B45B39" stroke="#8E4229" stroke-width="2.5"/>' + fleur(300, 590, 31, "#F3C9B6", "#F8DDE1", contour="#8E4229")
    s += rameau(170, 700, 196, 70, 3, 40) + rameau(430, 700, -16, 70, 3, -40) + fleur(206, 706, 30, SAKURA) + fleur(394, 706, 30, TERRE) + fleur(300, 722, 24, CREME)
    return s + etoile(168, 236, 17) + etoile(432, 236, 17) + etoile(300, 194, 25)


def le_soleil():
    s = lueur(300, 390, 300, "#FFD27A", .8)
    for i in range(16):
        a = i * 22.5
        if i % 2 == 0:
            b1, b2, t = pol(300, 390, 118, a - 9), pol(300, 390, 118, a + 9), pol(300, 390, 214, a)
            s += f'<path d="M{p(b1[0])} {p(b1[1])}L{p(t[0])} {p(t[1])}L{p(b2[0])} {p(b2[1])}Z" fill="{OR}" stroke="{OR2}" stroke-width="2.5" stroke-linejoin="round"/>'
        else:
            b1, b2, t = pol(300, 390, 110, a - 9), pol(300, 390, 110, a + 9), pol(300, 390, 190, a + 5)
            c1, c2, c3, c4 = pol(300, 390, 140, a - 13), pol(300, 390, 160, a + 5), pol(300, 390, 165, a + 13), pol(300, 390, 135, a + 4)
            s += f'<path d="M{p(b1[0])} {p(b1[1])}C{p(c1[0])} {p(c1[1])} {p(c2[0])} {p(c2[1])} {p(t[0])} {p(t[1])}C{p(c3[0])} {p(c3[1])} {p(c4[0])} {p(c4[1])} {p(b2[0])} {p(b2[1])}Z" fill="{TERRE}" stroke="{OR2}" stroke-width="2" stroke-linejoin="round"/>'
    s += rond(300, 390, 112, "#F8DC9C", OR2, 4) + rond(300, 390, 98, "none", OR2, 1.6, .7)
    s += trait("M240 380Q258 398 276 380M324 380Q342 398 360 380", "#7A4A34", 5) + trait("M302 388Q292 412 304 416", "#7A4A34", 3.4) + trait("M272 438Q300 460 328 438", "#7A4A34", 4.6)
    s += rond(246, 420, 15, SAKURA, o=.75) + rond(354, 420, 15, SAKURA, o=.75) + etoile(300, 336, 17, OR2)
    for x, y, e in ((170, 668, 1), (420, 680, 1.05), (300, 728, 1.35)):
        s += f'<g transform="translate({x} {y}) scale({e})"><path d="M-96 34C-124 34 -122 -6 -92 -6C-92 -40 -44 -48 -32 -22C-16 -56 40 -48 40 -12C76 -22 104 34 70 34Z" fill="{CREME}" stroke="{OR2}" stroke-width="3.4"/>' + trait("M-62 10C-62 -8 -36 -10 -32 6M8 8C10 -12 38 -8 36 8", OR2, 2.6) + "</g>"
    return s


def dos():
    s = rayons(300, 480, 150, 250, 48, OR2, 2) + rond(300, 480, 142, "none", OR, 3) + rond(300, 480, 130, "none", OR2, 1.5)
    s += fleur(300, 480, 116, "#8A4730", OR, contour=OR)
    for y, k in ((200, 1), (760, -1)):
        s += croissant(300, y, 34, .62, OR, 90 * k) + etoile(300, y + 10 * k, 13, CREME) + etoile(228, y, 11) + etoile(372, y, 11) + etoile(178, y + 12 * k, 7, CREME) + etoile(422, y + 12 * k, 7, CREME)
    for a in range(0, 360, 45):
        x, y = pol(300, 480, 262, a)
        s += etoile(x, y, 11 if a % 90 else 18)
    return s


CARTES = {
    "la_lune": ("#2B2F57", "#171A36", "#2A3163", "#4A4A86", la_lune),
    "la_cle": ("#4B2A44", "#2A1628", "#57324F", "#3A2340", la_cle),
    "le_jardin": ("#2F5647", "#1B362D", "#F1D9B4", "#E9B98F", le_jardin),
    "la_luciole": ("#1F3A33", "#0F211C", "#1D4239", "#2E5F4E", la_luciole),
    "la_maree": ("#1F4152", "#122733", "#1A3547", "#3F6E80", la_maree),
    "le_miroir": ("#5A3A52", "#362133", "#6B4561", "#8C5F72", le_miroir),
    "la_bougie": ("#5E2F22", "#351A14", "#54291F", "#7C4230", la_bougie),
    "la_constellation": ("#222B5C", "#121737", "#19214B", "#35407E", la_constellation),
    "la_tasse": ("#6A4030", "#3F251C", "#7A4D3B", "#A36B4E", la_tasse),
    "le_papillon": ("#4A3160", "#2A1B3A", "#43305E", "#6C4C82", le_papillon),
    "la_lettre": ("#7A3D2B", "#48221A", "#8E4D38", "#B9745A", la_lettre),
    "le_soleil": ("#A5552F", "#6E331D", "#E7A56A", "#F1C693", le_soleil),
}

if __name__ == "__main__":
    for i, (ident, (f1, f2, d1, d2, dessin)) in enumerate(CARTES.items()):
        R.seed(40 + i)
        (SORTIE / f"{ident}.svg").write_text(cadre(f1, f2, d1, d2, dessin()), encoding="utf-8")
    R.seed(99)
    (SORTIE / "dos.svg").write_text(cadre("#7A3D2B", "#48221A", "", "", dos(), dos=True), encoding="utf-8")
    poids = sum(f.stat().st_size for f in SORTIE.glob("*.svg"))
    print(len(CARTES) + 1, "fichiers,", round(poids / 1024), "Ko")
