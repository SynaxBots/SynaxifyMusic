import type { Track } from '../types/lyrics';

export const FEATURED_QUERY_CHIPS = [
  { label: 'Kesariya', subtitle: 'Pritam & Arijit Singh' },
  { label: 'Jhol', subtitle: 'Maanu & Annural Khalid' },
  { label: 'Tum Hi Ho', subtitle: 'Arijit Singh' },
  { label: 'Husn', subtitle: 'Anuv Jain' },
  { label: 'Apna Bana Le', subtitle: 'Sachin-Jigar & Arijit Singh' },
  { label: 'Night Changes', subtitle: 'One Direction' },
];

/**
 * Initial featured tracks hydrated from the user-provided Synax Lyrics API success payload
 * so the stage opens instantaneously with full synced timing and multi-script support.
 */
export const FEATURED_TRACKS: Track[] = [
  {
    id: '10664060-itunes:1748567106',
    title: 'Jhol',
    artist: 'Maanu & Annural Khalid',
    album: 'Jhol',
    image:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/69/03/bc/6903bc23-ed74-eed5-e6e1-b472cd26a4c8/085365403741.jpg/600x600bb.jpg',
    thumbnail:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/69/03/bc/6903bc23-ed74-eed5-e6e1-b472cd26a4c8/085365403741.jpg/60x60bb.jpg',
    uri: 'itunes:1748567106',
    duration: 265,
    lyrics: {
      id: 10664060,
      name: 'Jhol',
      trackName: 'Jhol',
      artistName: 'Maanu, Annural Khalid',
      albumName: 'Jhol',
      duration: 265,
      instrumental: false,
      hasWordSync: false,
      plainLyrics: `Kevain tenu mei dikhaawan
Dillon russ gayi aan chaawaan
Teri yaadan ich bikhra mein, dunya sajaawaan

Sunn ve mein kithay jaawaan
Hun russ gayi aan raawaan
Mei te dassiya si, khwaabaan ich takya si
Le hun din v nai chariya

te dil ich toon
Meray mann ich toon
Jaddon vi nai hondi paas
Te tarapdi ay rooh

Te ravein tu kareeb sohni, haali na tu ja
Tu hi hai mera naseeb
Kaddi vi na jaavein door
Assi laa dittay jinnay vi tu mangdi ay taaray,

Meri jaan kaddi vi na darri meray pyaaray
dil ich tu
Meri hasrat ay tu
Assi teray uttay marday ne, sunday nai kyu

Hun te roz tenu chaanday jaanday
Teray husn uttay marday assi roz
Ki kariye sajna bol
Teray hi jhol uttay nachday saaray
Teray pyaar ich kariye ki hun bol
Sajna kya aavan kol

Kinnu poochaa mein
Esaas kithay rakhday ne, Gallan taalday, Te naal kevain, Hassday ne
Chad ditti mei umeedaan saari dunya ton
Aiwein lokaan diyaan gallan ich phassday ne

Nai Mei ni bol diyaan jhoot, meray te tera ay suroor
Teray uttay likhan ganay sonay jajjday ne
dilaan dee yaari saadi, ve dilaan da nayyo ae kasoor
Naal rehna si zaroor, saaday thay iraaday

Mera koye hor nai ae dass ditta dunya nu
Jaddon vi aavay apne naal lavay khushian nu
Jaddon v door javay, Jaan saadi kadd javay
Sajna ay teray kol vassna e chaavay

Muskura ke lay litti ay saadi zimevaari
Ni mein nai kitti kaddi vi teray ton badgumaani
Tu mera yaar si, dil aasmaan paar si
Ae dou dillaan da pyaar si o
Pyaar na si kaghazi par

Meri khaahish ay toon
Meri hasrat ay toon
Assi teray utthay marday ne manday nai kyun

Hun te roz tenu chaanday jaanday
Teray husn uttay marday assi roz
Ki kariye sajna bol

Teray hi jhol uttay nachday saaray
Teray pyaar ich kariye ki
hun bol Sajna kya aavan kol

Tere te mein waari jaavaan
Tere gunn gaavaan mein
Tere bin jee lagda nay ae
Bus tenu chavaan mein
hun raava mor

Hun te roz tenu chaanday jaanday
Teray husn uttay marday assi roz
Ki kariye sajna bol

Teray hi jhol uttay nachday saaray
Teray pyaar ich kariye ki hun bol
Sajna kya aavan kol`,
      syncedLyrics: `[00:19.00] Kevain tenu mei dikhaawan
[00:21.96] Dillon russ gayi aan chaawaan
[00:25.10] Teri yaadan ich bikhra mein, dunya sajaawaan
[00:31.29] Sunn ve mein kithay jaawaan
[00:34.46] Hun russ gayi aan raawaan
[00:37.38] Mei te dassiya si, khwaabaan ich takya si
[00:40.17] Le hun din v nai chariya
[00:42.32] te dil ich toon
[00:43.42] Meray mann ich toon
[00:45.07] Jaddon vi nai hondi paas
[00:46.66] Te tarapdi ay rooh
[00:48.24] Te ravein tu kareeb sohni, haali na tu ja
[00:51.16] Tu hi hai mera naseeb
[00:52.71] Kaddi vi na jaavein door
[00:54.36] Assi laa dittay jinnay vi tu mangdi ay taaray,
[00:57.98] Meri jaan kaddi vi na darri meray pyaaray
[01:00.86] dil ich tu
[01:02.25] Meri hasrat ay tu
[01:03.53] Assi teray uttay marday ne, sunday nai kyu
[01:07.05] Hun te roz tenu chaanday jaanday
[01:11.20] Teray husn uttay marday assi roz
[01:15.28] Ki kariye sajna bol
[01:19.44] Teray hi jhol uttay nachday saaray
[01:23.69] Teray pyaar ich kariye ki hun bol
[01:27.33] Sajna kya aavan kol
[01:30.29] 
[01:38.98] Kinnu poochaa mein
[01:39.71] Esaas kithay rakhday ne, Gallan taalday, Te naal kevain, Hassday ne
[01:45.06] Chad ditti mei umeedaan saari dunya ton
[01:48.25] Aiwein lokaan diyaan gallan ich phassday ne
[01:51.16] Nai Mei ni bol diyaan jhoot, meray te tera ay suroor
[01:54.12] Teray uttay likhan ganay sonay jajjday ne
[01:57.25] dilaan dee yaari saadi, ve dilaan da nayyo ae kasoor
[02:00.43] Naal rehna si zaroor, saaday thay iraaday
[02:03.32] Mera koye hor nai ae dass ditta dunya nu
[02:06.54] Jaddon vi aavay apne naal lavay khushian nu
[02:09.60] Jaddon v door javay, Jaan saadi kadd javay
[02:12.60] Sajna ay teray kol vassna e chaavay
[02:15.81] Muskura ke lay litti ay saadi zimevaari
[02:18.82] Ni mein nai kitti kaddi vi teray ton badgumaani
[02:21.93] Tu mera yaar si, dil aasmaan paar si
[02:24.69] Ae dou dillaan da pyaar si o
[02:26.38] Pyaar na si kaghazi par
[02:28.17] Meri khaahish ay toon
[02:34.45] Meri hasrat ay toon
[02:35.90] Assi teray utthay marday ne manday nai kyun
[02:39.33] Hun te roz tenu chaanday jaanday
[02:43.54] Teray husn uttay marday assi roz
[02:47.56] Ki kariye sajna bol
[02:51.79] Teray hi jhol uttay nachday saaray
[02:55.98] Teray pyaar ich kariye ki
[02:58.10] hun bol Sajna kya aavan kol
[03:03.13] 
[03:16.99] Tere te mein waari jaavaan
[03:22.16] Tere gunn gaavaan mein
[03:29.24] Tere bin jee lagda nay ae
[03:34.39] Bus tenu chavaan mein
[03:37.59] hun raava mor
[03:40.93] Hun te roz tenu chaanday jaanday
[03:45.10] Teray husn uttay marday assi roz
[03:48.86] Ki kariye sajna bol
[03:53.09] Teray hi jhol uttay nachday saaray
[03:57.37] Teray pyaar ich kariye ki hun bol
[04:01.29] Sajna kya aavan kol
[04:04.44] `,
    },
  },
  {
    id: '37858223-itunes:1793731820',
    title: 'Jhol (Acoustic)',
    artist: 'Maanu, Annural Khalid, Abdullah Siddiqui & Asfand',
    album: 'Jhol (Acoustic)',
    image:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/11/09/e3/1109e398-a090-f703-db6f-b952ea2aa787/artwork.jpg/600x600bb.jpg',
    thumbnail:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/11/09/e3/1109e398-a090-f703-db6f-b952ea2aa787/artwork.jpg/60x60bb.jpg',
    uri: 'itunes:1793731820',
    duration: 277,
    lyrics: {
      id: 37858223,
      name: 'Jhol (Acoustic)',
      trackName: 'Jhol (Acoustic)',
      artistName: 'Maanu, Annural Khalid, Abdullah Siddiqui, Asfand',
      albumName: 'Jhol (Acoustic)',
      duration: 277,
      instrumental: false,
      hasWordSync: false,
      plainLyrics: `کیویں تینوں میں وکھاواں؟
دلوں رُس گئیاں چھاواں
تیری یاداں 'چ بکھرا میں دنیا سجاواں

سن وے میں کتھے جاواں؟
ہُن چھپ گئیاں راہواں
میں تے دسّیا سی خواباں 'چ تکّیا سی
لے ہُن دن وی نہیں چڑھیا

تے دل 'چ تُو، میرے من 'چ
جد وی نہیں ہوندی پاس، تے تڑپ دی ایہہ روح
تے رہویں تُو قریب سوہنی، حالے نہ تُو جا
تُو ہی ہے میرا نصیب، کدی وی نہ جاویں دور

اسی لا دتے جِنّے وی تُو منگدی ایں تارے
میری جان، کدی وی نہ ڈریں میرے پیارے
دل 'چ تُو، میری حسرت
اسی تیرے اُتے مر دے نے، سن دے نہیں کیوں؟

ہُن تے روز تینوں چاہندے-چاہندے
تیرے حُسن تے مر دے اسی روز
کی کریے سجناں، بول؟

ہاں، تیرے ہی جھول اُتے نچ دے سارے
تیرے پیار 'چ کریے کی ہُن، بول؟
سجناں، کیا آواں کول؟

کینوں پُچھاں میں احساس کتھے رکھ دے نے؟
گلاں ٹال دے، تے نال کیویں ہس دے نے؟
چھڈ دتی میں امید ساری دنیا توں
ایویں لوکاں دیاں گلاں 'چ پھس دے نے

نی میں نہیں بول دیاں جھوٹ، میرے 'تے تیرا اے سُرور
تیرے اُتے لکھاں گانے سوہنے جچ دے نے
دلاں دی یاری ساڈی، وے دلاں دا نہیوں اے قصور
نال رہنا سی ضرور، ساڈے تے ارادے

میرا کوئی ہور نہیں، ایہہ دس دتا دنیا نوں
جدوں وی آوے اپنے نال لاوے خوشیاں نوں
جدوں وی دور جاوے، جان ساڈی کڈھ جاوے
سجناں، ایہہ تیرے کول وسنا ہی چاہوے

مسکرا کے لے لتی ایہہ ساڈی ذمہ واری
نی میں نہیں کیتی کدی وی تیرے توں بدگمانی
تُو میرا یار سی، دل آسمان پار سی
ایہہ دو دلاں دا پیار سی
او پیار نہ سی کاغذی، پر

میری خواہش تُو، میری حسرت
اسی تیرے اُتے مر دے نے، منّ دے نہیں کیوں؟

ہُن تے روز تینوں چاہندے-چاہندے
تیرے حُسن تے مر دے اسی روز
کی کریے سجناں، بول؟

تیرے ہی جھول اُتے نچ دے سارے
تیرے پیار 'چ کریے کی ہُن، بول؟
سجناں، کیا آواں کول؟

تیرے تے میں واری جاواں
تیرے گن گاواں میں
تیرے بن جی لگ دا نہیں ایہہ
بس تینوں چاہواں میں
ہُن راہواں موڑ

ہُن تے روز تینوں چاہندے-چاہندے
تیرے حُسن تے مر دے اسی روز
کی کریے سجناں، بول؟

ہاں، تیرے ہی جھول اُتے نچ دے سارے
تیرے پیار 'چ کریے کی ہُن، بول؟
سجناں، کیا آواں کول؟ ہمم`,
      syncedLyrics: `[00:19.55] کیویں تینوں میں وکھاواں؟
[00:22.72] دلوں رُس گئیاں چھاواں
[00:25.92] تیری یاداں 'چ بکھرا میں دنیا سجاواں
[00:32.24] سن وے میں کتھے جاواں؟
[00:35.58] ہُن چھپ گئیاں راہواں
[00:38.74] میں تے دسّیا سی خواباں 'چ تکّیا سی
[00:41.78] لے ہُن دن وی نہیں چڑھیا
[00:43.74] تے دل 'چ تُو، میرے من 'چ
[00:46.74] جد وی نہیں ہوندی پاس، تے تڑپ دی ایہہ روح
[00:49.99] تے رہویں تُو قریب سوہنی، حالے نہ تُو جا
[00:53.29] تُو ہی ہے میرا نصیب، کدی وی نہ جاویں دور
[00:56.55] اسی لا دتے جِنّے وی تُو منگدی ایں تارے
[01:00.04] میری جان، کدی وی نہ ڈریں میرے پیارے
[01:03.21] دل 'چ تُو، میری حسرت
[01:05.93] اسی تیرے اُتے مر دے نے، سن دے نہیں کیوں؟
[01:09.56] ہُن تے روز تینوں چاہندے-چاہندے
[01:13.95] تیرے حُسن تے مر دے اسی روز
[01:17.95] کی کریے سجناں، بول؟
[01:21.90] ہاں، تیرے ہی جھول اُتے نچ دے سارے
[01:26.76] تیرے پیار 'چ کریے کی ہُن، بول؟
[01:30.70] سجناں، کیا آواں کول؟
[01:42.79] کینوں پُچھاں میں احساس کتھے رکھ دے نے؟
[01:46.06] گلاں ٹال دے، تے نال کیویں ہس دے نے؟
[01:49.18] چھڈ دتی میں امید ساری دنیا توں
[01:52.37] ایویں لوکاں دیاں گلاں 'چ پھس دے نے
[01:55.32] نی میں نہیں بول دیاں جھوٹ، میرے 'تے تیرا اے سُرور
[01:58.72] تیرے اُتے لکھاں گانے سوہنے جچ دے نے
[02:01.87] دلاں دی یاری ساڈی، وے دلاں دا نہیوں اے قصور
[02:05.16] نال رہنا سی ضرور، ساڈے تے ارادے
[02:08.24] میرا کوئی ہور نہیں، ایہہ دس دتا دنیا نوں
[02:11.47] جدوں وی آوے اپنے نال لاوے خوشیاں نوں
[02:14.61] جدوں وی دور جاوے، جان ساڈی کڈھ جاوے
[02:17.96] سجناں، ایہہ تیرے کول وسنا ہی چاہوے
[02:21.18] مسکرا کے لے لتی ایہہ ساڈی ذمہ واری
[02:24.26] نی میں نہیں کیتی کدی وی تیرے توں بدگمانی
[02:27.35] تُو میرا یار سی، دل آسمان پار سی
[02:30.23] ایہہ دو دلاں دا پیار سی
[02:31.64] او پیار نہ سی کاغذی، پر
[02:34.00] میری خواہش تُو، میری حسرت
[02:41.98] اسی تیرے اُتے مر دے نے، منّ دے نہیں کیوں؟
[02:45.64] ہُن تے روز تینوں چاہندے-چاہندے
[02:49.99] تیرے حُسن تے مر دے اسی روز
[02:53.93] کی کریے سجناں، بول؟
[02:58.38] تیرے ہی جھول اُتے نچ دے سارے
[03:02.71] تیرے پیار 'چ کریے کی ہُن، بول؟
[03:06.76] سجناں، کیا آواں کول؟
[03:10.78] 
[03:25.05] تیرے تے میں واری جاواں
[03:30.06] تیرے گن گاواں میں
[03:37.62] تیرے بن جی لگ دا نہیں ایہہ
[03:42.75] بس تینوں چاہواں میں
[03:46.13] ہُن راہواں موڑ
[03:49.62] ہُن تے روز تینوں چاہندے-چاہندے
[03:53.94] تیرے حُسن تے مر دے اسی روز
[03:57.90] کی کریے سجناں، بول؟
[04:01.90] ہاں، تیرے ہی جھول اُتے نچ دے سارے
[04:06.71] تیرے پیار 'چ کریے کی ہُن، بول؟
[04:10.62] سجناں، کیا آواں کول؟ ہمم
[04:20.33] `,
    },
  },
];
