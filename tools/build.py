"""Build the website from the mockup pages in invite/project.

Run from the website folder:  python tools/build.py
It writes index.html (one <template> per screen) and js/pages.js
(one page class per screen). Edit the mockup .dc.html files or the
overrides in this script, then build again.
"""
import io, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
SRC = os.path.join(os.path.dirname(SITE), 'invite', 'project')
BLOBS = json.load(open(os.path.join(HERE, 'blobmap.json')))

# screen id, mockup file, route hash, page class name
SCREENS = [
    ('pembuka', 'Main', '#/', 'PembukaPage'),
    ('kartu', 'Stationery', '#/kartu', 'KartuPage'),
    ('undangan', 'Invitation', '#/undangan', 'UndanganPage'),
    ('hadiah', 'Gift', '#/hadiah', 'HadiahPage'),
    ('rsvp', 'Rsvp', '#/rsvp', 'RsvpPage'),
]
LINKS = {s[1] + '.dc.html': s[2] for s in SCREENS}


def read(name):
    return io.open(os.path.join(SRC, name + '.dc.html'), encoding='utf-8').read()


def blobs(s):
    return re.sub(r'/_blob/([0-9a-f]{32})', lambda m: BLOBS[m.group(1)], s)


def links(s):
    for k, v in LINKS.items():
        s = s.replace('href="%s"' % k, 'href="%s"' % v)
    # external links open in a new tab
    s = re.sub(r'<a ([^>]*?)href="(https?://[^"]+)"', r'<a \1href="\2" target="_blank" rel="noopener"', s)
    return s


def lazy(s):
    # images below the first screen load on demand
    return re.sub(r'<img (?![^>]*loading=)', '<img loading="lazy" decoding="async" ', s)


def parts(name):
    doc = read(name)
    style = re.search(r'<style>(.*?)</style>', doc, re.S).group(1)
    markup = re.search(r'</helmet>(.*?)</x-dc>', doc, re.S).group(1).strip()
    script = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', doc, re.S).group(1).strip()
    return style, markup, script


def sub1(s, old, new, label):
    if s.count(old) != 1:
        raise SystemExit('override "%s": expected 1 match, found %d' % (label, s.count(old)))
    return s.replace(old, new)


# ---- per-screen changes for the live site -------------------------------

def fix_undangan(markup, script):
    # music: follow the shared player, hide the button when no song file exists
    script = sub1(script, "musicOn: S.music, musicOff: !S.music, spinState: S.music ? 'running' : 'paused',",
                  "musicOn: Music.on, musicOff: !Music.on, spinState: Music.on ? 'running' : 'paused', musicShow: Music.available ? 'flex' : 'none',", 'music vals')
    script = sub1(script, "musicLabel: S.music ? 'Jeda musik' : 'Putar musik',",
                  "musicLabel: Music.on ? 'Jeda musik' : 'Putar musik',", 'music label')
    script = sub1(script, "toggleMusic: () => this.setState({ music: !S.music }),",
                  "toggleMusic: () => { Music.toggle(); this.setState({}); },", 'music toggle')
    script = sub1(script, "constructor(p) { super(p);",
                  "constructor(p) { super(p); Music.listen(() => this.setState({}));", 'music listen')
    markup = sub1(markup, '<button class="vinyl" onClick="{{ toggleMusic }}"',
                  '<button class="vinyl" onClick="{{ toggleMusic }}" data-display="{{ musicShow }}"', 'vinyl')
    # overflow:hidden on the root stops the bottom menu from sticking to the screen
    root_end = markup.index('>')
    markup = markup[:root_end].replace('; overflow: hidden', '; overflow: clip') + markup[root_end:]
    # the photo viewer covers the full screen, not only the gallery section
    markup = sub1(markup, '<div class="pop" style="position: absolute; inset: 0; z-index: 20;',
                  '<div class="pop" role="dialog" aria-modal="true" aria-label="Foto galeri" style="position: fixed; inset: 0; z-index: 60;', 'lightbox')
    return markup, script


def fix_rsvp(markup, script):
    markup = re.sub(r'\s*<p[^>]*>Contoh ucapan untuk mockup\.</p>', '', markup)
    markup = sub1(markup, '{{ wishCount }} ucapan dari tamu', '{{ wishCountText }}', 'wish count')
    # sending state on the submit button
    markup = re.sub(r'(<button type="submit" class="btn"[^>]*)>KIRIM KONFIRMASI</button>',
                    r'\1 disabled="{{ sending }}">{{ submitLabel }}</button>', markup)
    markup = sub1(markup, '<sc-if value="{{ sent }}"',
                  '<sc-if value="{{ sendErr }}" hint-placeholder-val="{{ false }}"><p role="alert" style="margin: 12px 24px 0; padding: 10px 14px; border-radius: 10px; background: #f6e3e5; color: #8a2a3a; font-size: 13px; text-align: center">{{ sendErr }}</p></sc-if>\n  <sc-if value="{{ sent }}"', 'send error')
    script = RSVP_SCRIPT
    return markup, script


RSVP_SCRIPT = r"""
class Component extends DCLogic {
  constructor(p) {
    super(p);
    this.state = { name: '', att: null, count: 1, msg: '', tried: false, sent: false, sending: false, sendErr: '', mine: null, list: null };
  }
  componentDidMount() {
    Rsvp.loadWishes().then((list) => this.setState({ list }));
  }
  renderVals() {
    const S = this.state;
    const looks = [
      { align: 'flex-start', bg: '#fffdf8', fg: '#3a2a2c', radius: '22px 22px 22px 4px', tilt: '-1deg', av: '#efe6d6' },
      { align: 'flex-end', bg: '#5e1a28', fg: '#f8f0e2', radius: '22px 22px 4px 22px', tilt: '1deg', av: '#f8f0e2' },
      { align: 'flex-start', bg: '#e4e6d6', fg: '#3a2a2c', radius: '22px 22px 22px 4px', tilt: '-.5deg', av: '#fffdf8' }
    ];
    const base = S.list || [];
    const wishes = (S.mine ? [S.mine, ...base] : base).map((w, i) => ({ ...w, ...looks[i % 3], initial: (w.name || '?').trim().charAt(0).toUpperCase() }));
    const on = (v) => S.att === v;
    return {
      showForm: !S.sent, sent: S.sent,
      name: S.name, msg: S.msg, count: S.count,
      nameErr: S.tried && !S.name.trim(), attErr: S.tried && !S.att,
      attending: S.att !== 'no',
      yesOn: on('yes') ? 'true' : 'false', noOn: on('no') ? 'true' : 'false',
      yesBg: on('yes') ? '#5e1a28' : '#fffdf8', yesFg: on('yes') ? '#f8f3ea' : '#5e1a28',
      noBg: on('no') ? '#5e1a28' : '#fffdf8', noFg: on('no') ? '#f8f3ea' : '#5e1a28',
      setName: (e) => this.setState({ name: e.target.value }),
      setMsg: (e) => this.setState({ msg: e.target.value }),
      pickYes: () => this.setState({ att: 'yes' }),
      pickNo: () => this.setState({ att: 'no' }),
      dec: () => this.setState({ count: Math.max(1, S.count - 1) }),
      inc: () => this.setState({ count: Math.min(5, S.count + 1) }),
      sending: S.sending, submitLabel: S.sending ? 'MENGIRIM…' : 'KIRIM KONFIRMASI',
      sendErr: S.sendErr,
      submit: (e) => {
        e.preventDefault();
        if (S.sending) return;
        if (!S.name.trim() || !S.att) { this.setState({ tried: true }); return; }
        const entry = {
          name: S.name.trim(),
          attendance: S.att === 'yes' ? 'Hadir' : 'Berhalangan',
          guests: S.att === 'yes' ? S.count : 0,
          message: S.msg.trim()
        };
        this.setState({ sending: true, sendErr: '' });
        Rsvp.send(entry).then(() => {
          const tag = S.att === 'yes' ? 'Hadir · ' + S.count + ' orang' : 'Berhalangan';
          this.setState({ sending: false, sent: true, mine: { name: entry.name, tag, text: entry.message || 'Selamat berbahagia!' } });
        }).catch(() => {
          this.setState({ sending: false, sendErr: 'Konfirmasi belum terkirim. Periksa koneksi internet Anda, lalu coba lagi.' });
        });
      },
      thanks: S.att === 'yes'
        ? 'Konfirmasi Anda untuk ' + S.count + ' orang sudah kami terima. Sampai jumpa di hari bahagia kami.'
        : 'Terima kasih atas doa Anda. Kehadiran Anda akan selalu kami rindukan.',
      reset: () => this.setState({ sent: false, tried: false, mine: null }),
      wishes, wishCount: wishes.length,
      wishCountText: S.list === null ? 'Memuat ucapan…' : (wishes.length ? wishes.length + ' ucapan dari tamu' : 'Jadilah yang pertama mengirim ucapan')
    };
  }
}
"""

FIXES = {'undangan': fix_undangan, 'rsvp': fix_rsvp}
EXTRA_CSS = {'undangan': '.vinyl[data-display="none"]{display:none!important}'}


def main():
    templates, classes, routes = [], [], {}
    for sid, name, route, cls in SCREENS:
        style, markup, script = parts(name)
        if sid in FIXES:
            markup, script = FIXES[sid](markup, script)
        markup = lazy(links(blobs(markup)))
        style = blobs(style) + EXTRA_CSS.get(sid, '')
        script = blobs(script)
        script = re.sub(r'\bclass Component extends DCLogic', 'class %s extends DCLogic' % cls, script)
        templates.append('<template id="tpl-%s" data-route="%s">\n<style>%s</style>\n%s\n</template>' % (sid, route, style.strip(), markup))
        classes.append(script.strip())
        routes[sid] = cls
    pages_js = '/* Generated by tools/build.py from the mockup pages. Edit the mockups or build.py, not this file. */\n' \
        + '\n\n'.join(classes) + '\n\nwindow.Pages = {%s};\n' % ', '.join('%s: %s' % (k, v) for k, v in routes.items())
    io.open(os.path.join(SITE, 'js', 'pages.js'), 'w', encoding='utf-8', newline='\n').write(pages_js)

    shell = io.open(os.path.join(HERE, 'index.template.html'), encoding='utf-8').read()
    html = shell.replace('<!-- SCREENS -->', '\n'.join(templates))
    io.open(os.path.join(SITE, 'index.html'), 'w', encoding='utf-8', newline='\n').write(html)
    print('index.html and js/pages.js written:', ', '.join(routes))


if __name__ == '__main__':
    main()
