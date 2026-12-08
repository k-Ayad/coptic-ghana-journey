# Content to confirm

Every ★ / [CONFIRM] item from `docs/GAME_DESIGN_SPEC.md`. All nine churches keep `isDemo: true` until Kerllos confirms.
Where it lives: `src/app/core/data/` (church fields in `churches.data.ts`).

## Applies to every church
- **Position** (`position`, `positionConfirmed: false`): all nine lat/lon values are unconfirmed.
- **Founded**: shown as "To be confirmed" in `about.facts`.
- **Word** and **Adinkra** (`confirm: true`): every local word and Adinkra meaning. Word audio (`audio/words/{id}.mp3`) and Adinkra art (`adinkra/{id}.svg`) files are not added yet.
- **Photo** (`photo`): not set for any church.

## 1 · St. Mark, Achimota (`st-mark-achimota`)
- Position: lat 5.6185, lon -0.2290
- Word: Akwaaba, "Welcome" (Twi)
- Adinkra: Gye Nyame, "Except God: the greatness of God"
- Optional recorded choir audio `audio/choir/st-mark.mp3` (not added)

## 2 · St. George, Hobor Asalaja (`st-george-hobor-asalaja`)
- City: "Hobor Asalaja" (place name not verified)
- Region: Greater Accra
- Position: lat 5.7050, lon -0.3000 (**placeholder**)
- Ghana link: "Ghana's young people are learning trades in towns all over the country."
- Word: Medaase, "Thank you" (Twi)
- Adinkra: Hwemudua, "Measuring stick: doing things well"
- Game (Workshop Hero): which trades the centre teaches (sewing, carpentry, computers, first aid)

## 3 · St. Peter, Kasoa (`st-peter-kasoa`)
- Region: Central
- Position: lat 5.5345, lon -0.4170
- Word: Mema wo akye, "Good morning" (Twi)
- Adinkra: Nyame Dua, "God's tree: God is with us"

## 4 · St. Philopater, Dansoman (`st-philopater-dansoman`)
- Position: lat 5.5480, lon -0.2620
- Word: Ɛte sɛn?, "How are you?" (Twi)
- Adinkra: Ese ne Tekrema, "Teeth and tongue: friendship"

## 5 · St. Moses, Battor Adidokpavu (`st-moses-battor`)
- Position: lat 6.0850, lon 0.4150
- Ghana link: "The Volta River flows into the sea at Ada, east of Accra."
- Word: Woezɔ, "Welcome" (Ewe)
- Adinkra: Dwennimmen, "Ram's horns: humble and strong"

## 6 · St. Paul Monastery, Tema (`st-paul-monastery-tema`)
- Position: lat 5.7000, lon -0.0300
- Word: Nyame nhyira wo, "God bless you" (Twi)
- Adinkra: Sankofa, "Go back and fetch it: learn from the past"

## 7 · St. Mathew, Tema (`st-mathew-tema`)
- Position: lat 5.6700, lon -0.0100
- Ghana link: "Tema has Ghana's biggest harbour."
- Word: Oyiwaladonn, "Thank you" (Ga)
- Adinkra: Mate Masie, "What I hear, I keep: wisdom"

## 8 · St. Mary, Abeka Lapaz (`st-mary-abeka`)
- City: "Abeka Lapaz" (the banner says "Abeka, Labaz")
- Position: lat 5.5950, lon -0.2450
- Ghana link: "Abeka is a busy neighbourhood in the north-west of Accra."
- Word: Akpe, "Thank you" (Ewe)
- Adinkra: Boa Me Na Me Mmoa Wo, "Help me and let me help you"
- Game (Raise the Hospital): floor names (Foundation … Roof & cross) and the end-card text "The real St. Mary hospital is being built in Abeka."
- Photo `images/st-mary-hospital.jpg` (not added)

## 9 · St. Antony (`st-antony`)
- City: "Mansoura" (place name not verified)
- Region: Central
- Position: lat 5.5620, lon -0.3400 (**placeholder**)
- Word: Nante yie, "Walk well / safe journey" (Twi)
- Adinkra: Nkyinkyim, "Twisting path: keep going"

## Ghana facts (`ghana-facts.data.ts`)
- #10 Kumasi: "The Garden City" and the Kejetia market line
- #11 Mole National Park: "Elephants!" line

## City facts (`city-facts.data.ts`)
- Tamale: "The biggest city in the north."
- Cape Coast: "A historic coastal town with a famous castle."
- Kumasi: same line as Ghana fact #10

## Not yet in the data (later phases)
- Tro-tro slogan "Nyame Adom" (§9.5)

## Map layout note
The nine real positions are too close at 1500 px per degree, so five churches carry a visual `mapNudge` (St. Mark, St. Philopater, St. Paul, St. Mathew, St. Mary). Lat/lon stay the real values. `npm run check:churches` re-checks land, distances and spawn clearance.
