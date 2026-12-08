/** "Did you know?" facts (docs/GAME_DESIGN_SPEC.md §4.1). Cocoa pod N reveals fact N. */
export interface GhanaFact {
  id: string;
  label: string;
  value: string;
  note: string;
  /** ★ unconfirmed — listed in docs/CONTENT-TODO.md. */
  confirm?: boolean;
}

export const GHANA_FACTS: readonly GhanaFact[] = [
  { id: 'capital', label: 'Capital', value: 'Accra', note: 'On the coast of the Gulf of Guinea. Most of our churches are in Greater Accra.' },
  { id: 'independence', label: 'Independence', value: '6 March 1957', note: 'One of the first African countries south of the Sahara to become independent.' },
  { id: 'flag', label: 'Flag', value: 'Red, gold, green & a black star', note: 'The Black Star stands for African freedom.' },
  { id: 'regions', label: 'Regions', value: '16 regions', note: 'Our churches are in Greater Accra, Central and Volta.' },
  { id: 'languages', label: 'Languages', value: 'English + 80 more', note: 'Twi (Akan) is the most widely spoken; Ga in Accra; Ewe in the Volta Region.' },
  { id: 'lake-volta', label: 'Lake Volta', value: 'A giant man-made lake', note: 'Made by the Akosombo Dam. It blocks the walk across the middle of the map.' },
  { id: 'cocoa', label: 'Cocoa', value: 'World-class cocoa', note: 'Ghana is one of the largest cocoa growers in the world.' },
  { id: 'kente', label: 'Kente', value: 'Woven by hand', note: 'Bright strip-woven cloth of the Asante and Ewe peoples.' },
  { id: 'money', label: 'Money', value: 'The cedi', note: "Ghana's money is the cedi; one cedi has 100 pesewas." },
  { id: 'kumasi', label: 'Kumasi', value: 'The Garden City', note: 'Capital of the Ashanti Region and home of the huge Kejetia market.', confirm: true }, // ★
  { id: 'mole', label: 'Mole National Park', value: 'Elephants!', note: "Ghana's largest wildlife park, in the north, where elephants roam.", confirm: true }, // ★
  { id: 'food', label: 'Food', value: 'Fufu, jollof & kelewele', note: 'Pounded fufu with soup, jollof rice, and spicy fried plantain.' },
];
