# 🎄 The Great Christmas Quiz

A multiple-choice family quiz. The laptop (plugged into the TV) is the big screen and quizmaster. Everyone plays on their own phone.

## Starting it

1. Double-click **`start-quiz.bat`**. It opens the TV screen in your browser. (Or run `npm start` and open http://localhost:3000/host.)
2. If Windows asks about the firewall, tick **Private networks** and allow it. Phones can't connect otherwise.
3. Click once on the TV screen to switch on the sound and go full screen.
4. Everyone connects to the home Wi-Fi and scans the QR code on the TV.
5. Press **Start** (or Space).

## Controls on the TV

| Key | Action |
|---|---|
| Space / Enter / → | Next / skip ahead |
| P | Pause / resume |
| M | Music on/off |
| S | Settings |
| F | Full screen |

With **Auto-advance** on (the default), the quiz runs itself and nobody needs to touch the laptop.

## Settings (⚙️ on the TV)

- **Look & text**: 6 themes, heading and question fonts, TV text size, default phone text size, snow, fairy lights, quiz title.
- **Music & voice**: background music (music-box carols, ambient snowfall, fireside, or your own MP3s), volume, quizmaster voice, speaking speed, whether options and fun facts are read out, and quizmaster banter.
- **Game**: number of questions, time limit, how often the leaderboard shows, auto-advance, speed bonus.
- **Question packs**: choose packs, import new ones, download templates.

Each phone also has its own ⚙️ for text size, font, high contrast, snow and vibration. Phones never play music.

## Changing settings from a phone

On a phone, tap ⚙️ and then **🔐 Quiz settings**, or open `http://<laptop-address>:3000/admin`. It asks for the admin password: `santa` until you change it in ⚙️ Settings → Connection. You then get the same settings as the TV. While a game is running, phones can change the look, music and voice, but not the question packs or the number of questions. The password is only meant to stop accidental changes; it isn't secure.

## Your own music

Put `.mp3` files in the **`music`** folder. Then pick "My music folder" or a single song in Settings → Music & voice.

## Question packs

Built-in packs are in `packs/`: **Pub Quiz Classics** (306), **Christmas Crackers** (103) and **Family Fun** (73). Questions aren't repeated across games until you've used them all. You can reset this in Settings → Game.

To add more, use Settings → Question packs → **Import pack…** or drop files into `packs/imported/` and press Reload.

**CSV (easiest, works with Excel or Google Sheets):**

```
category,question,correct,wrong1,wrong2,wrong3,fact
Geography,What is the capital of Australia?,Canberra,Sydney,Melbourne,Perth,Optional fun fact
```

**JSON:**

```json
{
  "name": "My Pack", "emoji": "🎁",
  "questions": [
    { "category": "Music", "question": "How many strings on a guitar?",
      "options": ["Four", "Five", "Six", "Twelve"], "answer": "Six", "fact": "optional" }
  ]
}
```

`answer` can be the option text, a letter (A–F) or an index (0 = first). You can give 2 to 6 options. Options are shuffled automatically, except 2-option True/False questions.

## Voice

Questions are read aloud by Microsoft's free neural voices, which sound very natural. This needs an internet connection. Each line is cached in `data/tts-cache` after it's first generated. If the voice service is unreachable, it falls back to the laptop's built-in voice.

## Fire TV version

There's also a version that runs entirely on an Amazon Fire TV Stick, so the laptop isn't needed. Phones join it the same way, and the TV is controlled with the Fire TV remote. It can update itself from inside the app. See [firetv/README.md](firetv/README.md) for how to install it.
