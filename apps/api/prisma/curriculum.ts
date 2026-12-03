const puzzle = (
  title: string,
  category: string,
  difficulty: number,
  flag: string,
  description: string,
  hints: string[],
) => ({
  title,
  category,
  difficulty,
  flag: `TSUKUYOMI{${flag}}`,
  story:
    "The archive is unreliable. Verify the evidence, recover the fragment, and find your way out.",
  description,
  hints,
});
const b64 = (s: string) => Buffer.from(`TSUKUYOMI{${s}}`).toString("base64");
const hex = (s: string) => Buffer.from(`TSUKUYOMI{${s}}`).toString("hex");
const rot = (s: string) =>
  s.replace(/[a-z]/gi, (c) =>
    String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() <= "m" ? 13 : -13)),
  );
export const chapters = [
  {
    slug: "awakening",
    title: "The Awakening",
    summary: "A transmission breaks the silence. Read what the signal hides.",
    memory: [
      "The First Signal",
      "You were not the first to hear it. But you were the first to keep a copy.",
    ],
    challenges: [
      puzzle(
        "First Signal",
        "Encoding",
        1,
        "first_awakened",
        `A transmission arrived encoded:\n\n${b64("first_awakened")}\n\nDecode the transmission and submit its exact text.`,
        [
          "The alphabet contains 64 characters.",
          "Decode Base64 into UTF-8 text.",
        ],
      ),
      puzzle(
        "Hex Archive",
        "Encoding",
        1,
        "archive_open",
        `Recover the ASCII text represented by these bytes:\n\n${hex("archive_open")}`,
        [
          "Each pair represents one byte.",
          "Parse pairs as base 16, then convert each byte to a character.",
        ],
      ),
    ],
  },
  {
    slug: "lost-memories",
    title: "Lost Memories",
    summary: "Reconstruct a timeline and question the file extension.",
    memory: [
      "A Name Beneath a Name",
      "A label is a claim. The bytes are evidence.",
    ],
    challenges: [
      puzzle(
        "False Extension",
        "Forensics",
        1,
        "png",
        "A file called memory.jpg begins with these bytes:\n89 50 4E 47 0D 0A 1A 0A\n\nIdentify its actual format. Submit TSUKUYOMI{format} in lowercase.",
        [
          "File signatures are also called magic bytes.",
          "89 followed by PNG identifies a Portable Network Graphics file.",
        ],
      ),
      puzzle(
        "Broken Timeline",
        "Forensics",
        2,
        "beacon",
        "Recovered events (UTC):\n2026-12-01T05:00:03Z — gate\n2026-12-01T05:00:01Z — beacon\n2026-12-01T05:00:02Z — mirror\n\nWhich event happened first? Wrap its name in the flag format.",
        [
          "Sort by timestamp, not row order.",
          "The smallest seconds value is 01.",
        ],
      ),
    ],
  },
  {
    slug: "moon-cipher",
    title: "The Moon Cipher",
    summary: "Break classical ciphers and recover words erased by the moon.",
    memory: [
      "The Shift",
      "The moon moved the letters. It could not move their meaning.",
    ],
    challenges: [
      puzzle(
        "Thirteen Moons",
        "Cryptography",
        2,
        "moon_revealed",
        `Apply ROT13 to this record:\n\n${rot("TSUKUYOMI{moon_revealed}")}`,
        [
          "Rotate each letter by thirteen places.",
          "Applying ROT13 twice restores the original text.",
        ],
      ),
      puzzle(
        "The Mirror",
        "Cryptography",
        2,
        "look_again",
        "The archivist wrote the flag backwards:\n\n}niaga_kool{IMOYUKUST\n\nRestore its order.",
        [
          "The whole string is reversed.",
          "Start at the final T and read toward the first brace.",
        ],
      ),
    ],
  },
  {
    slug: "ghost-network",
    title: "Ghost Network",
    summary: "Follow fictional request trails through DNS and HTTP evidence.",
    memory: [
      "No Signal Is Silent",
      "Every message leaves a trace. Even a denial tells a story.",
    ],
    challenges: [
      puzzle(
        "A Redirected Thought",
        "Web",
        2,
        "follow_the_header",
        "Inspect this fictional HTTP response:\nHTTP/1.1 302 Found\nLocation: /vault?fragment=follow_the_header\nCache-Control: no-store\n\nExtract the fragment value and wrap it in the flag format.",
        [
          "A redirect destination is stored in Location.",
          "Read the query parameter after fragment=.",
        ],
      ),
      puzzle(
        "TXT From Nowhere",
        "Networking",
        2,
        "dns_whispers",
        'Fictional DNS records:\narchive.invalid A 192.0.2.10\narchive.invalid TXT "memory=dns_whispers"\n\nWrap the memory value from TXT in the flag format. No network request is needed.',
        ["TXT records contain text.", "Take the text after memory=."],
      ),
    ],
  },
  {
    slug: "fractured-identity",
    title: "Fractured Identity",
    summary:
      "Read identity claims and distinguish encoding from authentication.",
    memory: [
      "The Unsigned Self",
      "Anyone can write a claim. Trust begins with verification.",
    ],
    challenges: [
      puzzle(
        "A Borrowed Name",
        "Web",
        3,
        "claims_are_not_proof",
        `A fictional payload was Base64 encoded:\n\n${Buffer.from('{"role":"admin","fragment":"claims_are_not_proof"}').toString("base64")}\n\nDecode it and wrap the fragment value in the flag format. Decoding does not verify a signature.`,
        [
          "Decode the payload into JSON.",
          "Use the fragment property, not the role.",
        ],
      ),
      puzzle(
        "Permission Denied",
        "Access Control",
        3,
        "403",
        "An API knows the user's identity but refuses access to an admin-only record. Which HTTP status means Forbidden? Submit TSUKUYOMI{status_number}.",
        [
          "Authentication and authorization are different checks.",
          "401 means unauthenticated; 403 means forbidden.",
        ],
      ),
    ],
  },
  {
    slug: "silent-vault",
    title: "The Silent Vault",
    summary: "Explore binary representation and escaped text.",
    memory: [
      "A Door Made of Numbers",
      "The vault was never locked. We had forgotten how to read the key.",
    ],
    challenges: [
      puzzle(
        "Binary Echo",
        "Encoding",
        3,
        "key",
        "Convert these binary ASCII bytes to a word:\n01101011 01100101 01111001\n\nWrap the lowercase word in the flag format.",
        [
          "Convert each group of eight bits to decimal.",
          "107, 101, 121 map to ASCII letters.",
        ],
      ),
      puzzle(
        "Escaped Memory",
        "Web",
        3,
        "space_between",
        "Recover this URL-encoded text:\nTSUKUYOMI%7Bspace_between%7D\n\nSubmit the decoded text.",
        [
          "Percent escapes represent hexadecimal byte values.",
          "%7B and %7D are opening and closing braces.",
        ],
      ),
    ],
  },
  {
    slug: "reality-fracture",
    title: "Reality Fracture",
    summary: "Correlate evidence split across several records.",
    memory: [
      "The Missing Piece",
      "A single record can lie. Independent records can disagree usefully.",
    ],
    challenges: [
      puzzle(
        "Out of Order",
        "Forensics",
        4,
        "pieces_together",
        "Reassemble fragments in ascending order:\n03 = together\n01 = TSUKUYOMI{\n04 = }\n02 = pieces_\n\nDo not add whitespace.",
        ["Sort by the sequence number.", "Concatenate 01, 02, 03, 04."],
      ),
      puzzle(
        "Two Layers Deep",
        "Encoding",
        4,
        "reality_fractured",
        `The flag was converted to hexadecimal, then Base64 encoded:\n\n${Buffer.from(hex("reality_fractured")).toString("base64")}\n\nReverse the transformations.`,
        [
          "Undo the last transformation first.",
          "Decode Base64 to a hex string, then decode the hex bytes.",
        ],
      ),
    ],
  },
  {
    slug: "last-awakening",
    title: "The Last Awakening",
    summary: "Combine your techniques and recover the final reality key.",
    memory: ["Beyond the Illusion", "You escaped by checking the evidence."],
    challenges: [
      puzzle(
        "The Final Record",
        "Cryptography",
        4,
        "eyes_open",
        `This record is Base64 encoded ROT13 text:\n\n${Buffer.from(rot("TSUKUYOMI{eyes_open}")).toString("base64")}\n\nRecover the original flag.`,
        ["Decode Base64 first.", "Apply ROT13 to the decoded result."],
      ),
      puzzle(
        "Exit Condition",
        "Logic",
        5,
        "verify_then_trust",
        "Choose the phrase supported by the archive's evidence:\nA. trust_every_label\nB. verify_then_trust\nC. decode_means_authentic\n\nExtensions can lie. Identity claims can be unverified. Submit the supported phrase inside the flag format.",
        [
          "Recall False Extension and A Borrowed Name.",
          "Choose the phrase that asks you to verify evidence.",
        ],
      ),
    ],
  },
];
export const arena = [
  puzzle(
    "Eclipse Transmission",
    "Encoding",
    2,
    "eclipse_signal",
    `Decode this transmission:\n\n${b64("eclipse_signal")}`,
    ["The alphabet has 64 symbols.", "Decode Base64."],
  ),
  puzzle(
    "Crimson Bytes",
    "Encoding",
    3,
    "crimson_bytes",
    `Recover the text from these hex bytes:\n\n${hex("crimson_bytes")}`,
    ["Pairs of hex digits encode bytes.", "Decode each byte as ASCII."],
  ),
  puzzle(
    "The Other Side",
    "Cryptography",
    4,
    "beyond_the_moon",
    `Reverse ROT13:\n\n${rot("TSUKUYOMI{beyond_the_moon}")}`,
    ["Shift every letter by 13.", "Braces and underscores do not change."],
  ),
];
