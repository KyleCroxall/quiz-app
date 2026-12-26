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

## Sketchy Santa (not a quiz)

For 3 players or more. Everyone secretly draws something silly on their phone. The drawings go up on the TV one at a time, everyone else makes up a title for each, and then they all vote for the real one. 1,000 points for spotting it, 500 to the artist for everyone who does, and 500 for each person your fake title fools.

## Settings (⚙️ on the TV)

- **Look & text**: the TV design (Classic or Christmas village), 6 themes, heading and question fonts (including Grandstander, Emilys Candy, Cherry Bomb One and Baloo 2), TV text size, default phone text size, snow, fairy lights, quiz title.
- **Music & voice**: background music (a Christmas mix, music-box carols, jazz trio, sleigh-bell orchestra, choir, brass band, lo-fi, Carol of the Bells, folk band, harp, ambient snowfall, fireside, quiet and mysterious, or your own MP3s), volume, quizmaster voice, speaking speed, whether options and fun facts are read out, quizmaster banter, and whether chat messages are read aloud.
- **Game**: number of questions, time limit, how often the leaderboard shows, auto-advance, speed bonus.
- **Question packs**: choose packs, import new ones, download templates.

Each phone also has its own ⚙️ for text size, font, high contrast, snow and vibration. Phones never play music.

## The Christmas village

The TV has two designs. **Classic** is the original and the default. To try the other, go to Settings → Look & text → **TV design** and pick **Christmas village**. You can switch back whenever you like, and nothing else changes.

- Everyone who joins gets their own house on a snowy street. The regulars (Norman, Brenda, PC Holly and friends) wander past, stop for a chat and turn out to cheer the winner, and there's a sledging hill, a skating pond and a steam train. Now and then the TV drops in on the frozen pond, Santa's workshop or the reindeer stable, and every minute or so something enormous happens: Santa and the whole team fly over, a star whale swims past, a giant leans over the hills, there's a balloon parade, or an elf is fired out of a cannon.
- Answers are Christmas crackers, on the TV and on the phones. Each has its own colour, pattern and ornament, and the right one goes bang.
- Houses light up as people answer and gain decorations with each right answer. The scores are a sleigh race, and the winner gets fireworks and a delivery from Santa.
- Some stickers do things to the village: ❄️ throws a snowball, 🥳 sets off a firework and 🎁 drops a present.

### Things to do on your phone in the village lobby

- **Do up your house.** It's on your phone, and whatever you change goes up on the TV: shape, colours, patterns, lights, something daft on the roof, aerials, extensions, the garden and Christmas decorations. Tap a window to switch its light on or off. Your phone remembers your house for next time. It can only be changed in the lobby.
- **Send a letter** to another player, signed or anonymous. Postie Paula delivers it on the TV, and it can't be read until she has. Meanwhile you can follow it on a not very reliable tracking page. If a game is on, it waits until everyone's back in the lobby.
- **Throw a snowball** at somebody's house, make yours dance, let off a firework or shake up some snow.
- **Ring the bell** together to fill the Christmas magic meter. When it's full, look at the TV.

## Characters on the phones

In both designs, villagers and Christmas characters pop up on everyone's phones with something to say, but never while someone is choosing an answer. Catch one and they join that phone's album of friends, but be quick: they duck, dodge and pretend to be somewhere else, and a rare few are golden. To empty everyone's albums, use **Reset everyone's friends** in Settings → Game.

Between questions a cheeky elf runs from phone to phone. Tap him in time and the TV hears about it. Catching him doesn't change the scores, but in the village design there's an **Elf catcher** award at the end.

To turn them off for everyone, use **Characters on the phones** in Settings; each phone has its own switch under ⚙️ too.

## Party mix

**Party mix** in the village lobby plays a bit of everything in one game: questions, songs, pictures, flags and logos, from whichever packs and categories are ticked. The number of questions is the one in Settings → Game.

## Changing settings from a phone

On a phone, tap ⚙️ and then **🔐 Quiz settings**, or open `http://<laptop-address>:3000/admin`. It asks for the admin password: `santa` until you change it in ⚙️ Settings → Connection. You then get the same settings as the TV. While a game is running, phones can change the look, music and voice, but not the question packs or the number of questions. The password is only meant to stop accidental changes; it isn't secure.

## Your own music

Put `.mp3` files in the **`music`** folder. Then pick "My music folder" or a single song in Settings → Music & voice.

## Question packs

Built-in packs are in `packs/`: **Pub Quiz: Down the Local** (139), **Pub Quiz: Films** (111), **Pub Quiz: Geography** (87), **Pub Quiz: History** (85), **Pub Quiz: General Knowledge** (105), **Pub Quiz: Warm-Up** (178), **Pub Quiz: A Bit Harder** (179), **Christmas Crackers** (153), **Pub Quiz Classics** (292), **Pub Quiz: Proper Hard** (256), **Christmas: Know It All** (75) and **Family Fun** (73). Questions aren't repeated across games until you've used them all. You can reset this in Settings → Game.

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

## Music quiz ("Name that tune")

Press **🎵 Start music quiz** in the lobby and pick one or more decades (mix them however you like), then Start. The TV plays a few seconds of each song while the Santa-Synth dances along, and everyone picks the song on their phone. When the answer is revealed, the song plays on with its album art, quieter while the quizmaster is talking.

- Built-in packs: about 100 iconic songs from each decade: **60s, 70s, 80s, 90s, 00s and 10s** (602 songs in all). The clip length and whether the artist is shown are in Settings → 🎵 Music quiz.
- The clips are Apple's free 30-second song previews. They're found automatically, so this needs the internet. Apple only allows about 20 look-ups a minute, so the quiz looks songs up in the background and remembers them. Each song is only looked up once, in `data/song-cache.json`. **Get them all ready** in Settings → 🎵 Music quiz does every song in advance. Songs Apple doesn't have are skipped.
- To add your own songs, make a spreadsheet with the columns `artist`, `title` and `year`, save it as CSV and import it like a question pack. For example:

```
artist,title,year
Slade,Merry Xmas Everybody,1973
Wizzard,I Wish It Could Be Christmas Everyday,1973
```

The wrong answers are other songs from the same pack, so a pack needs at least 4 songs. 50 or more works best.

## Picture quiz ("Who is this?")

Press **📸 Start picture quiz** in the lobby and pick one or more categories: **Actors & Actresses, Musicians & Singers, Sportspeople, TV Personalities & Presenters, Historical Figures, Politicians & Royalty, Comedians** and **Fictional Characters** (50 each). The TV shows a photo and everyone picks who it is on their phone. The wrong answers are deliberately similar people (lookalikes, or the same sort of person born around the same time).

- Photos are free-to-use images from Wikipedia, found automatically, so this needs the internet. They're remembered in `data/picture-cache.json` and checked again every week. Anyone without a free photo on Wikipedia (or whose photo is removed) is simply left out. **Check them all** in Settings → 📸 Picture quiz does every one in advance.
- To add your own, make a CSV with a `name` column (and optionally `wiki`, the Wikipedia page title, if it differs) and import it like a question pack.

## Flags

The picture quiz also has four flag categories: **Flags of Europe** (with England, Scotland and Wales), **Asia & the Middle East**, **Africa**, and **the Americas & Oceania** (192 flags). Tick them in the 📸 picture quiz picker, on their own or mixed with faces. The wrong answers are flags that look alike (Chad and Romania, Ireland and Ivory Coast, the Nordic crosses…). The flags come straight from Wikimedia Commons, so this needs the internet.

## Messages to the TV and the weather

- In the lobby and between rounds, phones can send a short message or an animated sticker to the TV. Never during a question, rude words become 🎄, and Settings → Game can turn it off.
- The quizmaster reads lobby messages aloud, one at a time. If lots arrive at once only the odd one is read, and spam and repeats are skipped. Settings → Music & voice → **Read chat messages aloud** turns this off.
- The lobby shows the current weather under the title, starting with Scunthorpe. Type another town in Settings → **Weather in the lobby**, or clear it to hide the weather. It comes from the free Open-Meteo service and only the town name is sent.

## Hall of fame

The lobby shows a podium of who has won the most games this Christmas, with a crown for the champion, how many games have been played and the best score. A game counts when two or more people play and someone scores. Players are matched by name, so use the same name each time. It starts fresh each Christmas; Settings → Game can hide it or clear it with **Start again**.

## Logo quiz ("Whose logo is this?")

Press **🏷️ Start logo quiz** and pick categories: **Food & Drink, Shops & Supermarkets, TV Film & Entertainment, Tech & Apps, Cars & Travel, Fashion & Sport, Money Phones & Services** and **Famous Brands** (500 brands). Logos that spell out the brand's name start as a close-up of part of the logo and slowly zoom out while everyone answers; the whole logo shows at the reveal.

- Logos come from Brandfetch's free logo service, so this needs the internet.
- To add your own, make a CSV with `name` and `domain` columns (the brand's web address, like `nike.com`) and import it like a question pack.

## Voice

Questions are read aloud by Microsoft's free neural voices, which sound very natural. This needs an internet connection. Each line is cached in `data/tts-cache` after it's first generated. If the voice service is unreachable, it falls back to the laptop's built-in voice.

The quizmaster has hundreds of lines and works through them in turn, so jokes don't come round again quickly. They tease whoever is slowest to answer, notice winning streaks and comment on the scores. Turn off **banter** in Settings → Music & voice for just the plain facts. The wording is in `public/lines.json` if you'd like to change it; keep the first line of each list plain, as that's the one used when banter is off.

## Fire TV version

There's also a version that runs entirely on an Amazon Fire TV Stick, so the laptop isn't needed. Phones join it the same way, and the TV is controlled with the Fire TV remote. It can update itself from inside the app. See [firetv/README.md](firetv/README.md) for how to install it.
