import type { Shape } from "./models";
import {
  draw,
  finishSteps,
  letter,
  nearestRatio,
  priceOfSteps,
  shaded,
  sharpenSteps,
  SIZES,
  tidySteps,
  type Finish,
  type Seen,
  type Step,
} from "./tools";

// What merchants have wrong with their photos, and the best thing ImagenHub has for each.
// Every recipe here was tried on real photos. The merchant picks a problem and never has to write a prompt.

export interface Option {
  value: string;
  label: string;
  // How the recipe says it.
  words: string;
}

export interface Question {
  label: string;
  options: Option[];
  usual: string[];
  // One picture for each answer, or one answer for all.
  several: boolean;
  own: string;
}

interface Entry {
  group: "fix" | "more" | "print";
  // The problem, as the merchant would say it.
  title: string;
  line: string;
  // Its name on results and in History.
  name: string;
  verb: "Fix" | "Make";
  // What it makes, when that is not a photo.
  thing?: string;
  // Which photos to choose when the app cannot guess them.
  which: string;
  // Photos to start with. 0 when only the merchant knows which photo has the problem.
  tries: number;
  question?: Question;
  // An example of words to add, for recipes that draw.
  hint?: string;
  // Words that have to be in the picture itself.
  says?: string;
}

export const GROUPS: { value: Entry["group"]; title: string }[] = [
  { value: "fix", title: "Fix my photos" },
  { value: "more", title: "Get more photos" },
  { value: "print", title: "Print on demand" },
];

// Every product of a set gets the same scene, so each one is told in full.
const floor = (color: string, things: string, light = "soft daylight") =>
  `a smooth ${color} backdrop and floor in one color, ${things}, ${light} from the left`;

const SEASONS: (Option & { until: string })[] = [
  {
    value: "valentine",
    label: "Valentine's Day",
    words: floor("pale pink", "a few small red paper hearts on the floor on both sides"),
    until: "02-14",
  },
  {
    value: "easter",
    label: "Easter",
    words: floor("pale yellow", "three pastel painted eggs and a few daisies on the floor to the right"),
    until: "04-15",
  },
  {
    value: "mother",
    label: "Mother's Day",
    words: floor("powder pink", "a small bunch of white peonies lying on the floor to the right"),
    until: "05-12",
  },
  {
    value: "summer",
    label: "Summer",
    words: floor("light sky blue", "a little pale sand and two seashells to the right", "bright sunlight"),
    until: "08-10",
  },
  {
    value: "school",
    label: "Back to school",
    words: floor("warm yellow", "one closed notebook and two colored pencils lying to the right"),
    until: "09-10",
  },
  {
    value: "halloween",
    label: "Halloween",
    words: floor("deep orange", "two small pumpkins and three black paper bats to the right", "low light"),
    until: "10-31",
  },
  {
    value: "friday",
    label: "Black Friday",
    words: floor("matte black", "a thin line of warm light on the wall behind it", "soft light"),
    until: "11-30",
  },
  {
    value: "christmas",
    label: "Christmas",
    words: floor("deep green", "a fir twig and two red baubles on the floor to the right", "warm light"),
    until: "12-25",
  },
  {
    value: "lunar",
    label: "Lunar New Year",
    words: floor("bright red", "a branch of pink plum blossom to the right", "warm light"),
    until: "",
  },
  {
    value: "spring",
    label: "Spring",
    words: floor("mint green", "a few white cherry blossoms on the floor to the right"),
    until: "",
  },
  {
    value: "fall",
    label: "Fall",
    words: floor("warm beige", "a few orange maple leaves on the floor to the right", "golden light"),
    until: "",
  },
  {
    value: "winter",
    label: "Winter",
    words: floor("pale icy blue", "a little snow and one frosted fir twig to the right", "cool soft light"),
    until: "",
  },
];

const WEEK = 7 * 24 * 60 * 60 * 1000;

function nextSeason(): string {
  const day = new Date(Date.now() + WEEK).toISOString().slice(5, 10);
  return (SEASONS.find((entry) => entry.until >= day) ?? SEASONS[0]).value;
}

const plain = (value: string, label = value[0].toUpperCase() + value.slice(1)): Option => ({
  value,
  label,
  words: value,
});

export const PROBLEMS = {
  background: {
    group: "fix",
    title: "The background is messy",
    line: "Clean white behind it. The product is only redrawn when the photo is too small.",
    name: "Clean background",
    verb: "Fix",
    which: "Choose the photos with a messy background",
    tries: 0,
    hint: "keep the strap",
  },
  match: {
    group: "fix",
    title: "My photos do not match",
    line: "The same size, margin and background for every product",
    name: "Matching photos",
    verb: "Fix",
    which: "Choose the products that should match",
    tries: 0,
    hint: "keep the strap",
  },
  covered: {
    group: "fix",
    title: "A hand, hanger or stand is in it",
    line: "Taken out, and the product completed where it was covered",
    name: "Only the product",
    verb: "Fix",
    which: "Choose the photos with something in the way",
    tries: 0,
    hint: "keep the gift box",
  },
  text: {
    group: "fix",
    title: "Text, a badge or a border is on it",
    line: "A clean product photo without them",
    name: "Without text and badges",
    verb: "Fix",
    which: "Choose the photos with text, a badge or a border",
    tries: 0,
    hint: "keep the brand label on the front",
  },
  rejected: {
    group: "fix",
    title: "Google or a marketplace rejects it",
    line: "Pure white, 2048 pixels, the product large in the frame, nothing else on it",
    name: "Ready for marketplaces",
    verb: "Fix",
    which: "Choose the photos that were rejected",
    tries: 0,
    hint: "keep the brand label on the front",
  },
  small: {
    group: "fix",
    title: "It is small or blurry",
    line: "The same photo again, large and sharp",
    name: "Large and sharp",
    verb: "Fix",
    which: "Choose the small or blurry photos",
    tries: 0,
    hint: "the material is brushed cotton",
  },
  creased: {
    group: "fix",
    title: "It looks creased or dark",
    line: "Smooth, straight and well lit, like in a catalog",
    name: "Catalog photo",
    verb: "Fix",
    which: "Choose the creased or dark photos",
    tries: 0,
    hint: "sleeves folded behind",
  },
  more: {
    group: "more",
    title: "I only have one photo",
    line: "A close-up, a nice place, a person using it, and one from above",
    name: "More photos",
    verb: "Make",
    which: "Choose a product that needs more photos",
    tries: 1,
    question: {
      label: "Which photos do you want?",
      several: true,
      usual: ["close", "place", "person"],
      own: "",
      options: [
        {
          value: "close",
          label: "Close-up",
          words:
            "Take a close-up photo of this product for an online store. Come close to the part that sells it: its material, print, stitching or a special detail, filling the frame. Soft daylight, sharp focus, true colors.",
        },
        {
          value: "place",
          label: "In a nice place",
          words:
            "Take a photo of this product in the place where people use it, at home or outside, whichever suits it. No people. The product is in the middle, whole and sharp, and the place behind it is slightly out of focus. Natural light, true colors.",
        },
        {
          value: "person",
          label: "On a person",
          words:
            "Take a natural photo of an adult wearing, carrying or using this product, whichever suits it, in a place where it is used. If it is made for children or pets, the adult only holds it. The product is fully visible, sharp and the center of attention. Natural light, candid pose.",
        },
        {
          value: "above",
          label: "From above, with props",
          words:
            "Take a styled photo of this product from above for an online store. The product lies neatly on a surface that suits it, with two or three small props that go with it. The whole product is visible. Soft daylight, true colors.",
        },
      ],
    },
    hint: "calm beige tones",
  },
  person: {
    group: "more",
    title: "I want it on a person",
    line: "Someone wearing, carrying or using it, in real light",
    name: "On a person",
    verb: "Make",
    which: "Choose the products to show on a person",
    tries: 1,
    question: {
      label: "Who should it be?",
      several: false,
      usual: ["an adult"],
      own: "",
      options: [
        plain("an adult", "Whoever suits it"),
        plain("a woman"),
        plain("a man"),
        plain("the hands of an adult", "Only hands"),
      ],
    },
    hint: "in her forties, in a garden",
  },
  place: {
    group: "more",
    title: "I want it in a nice place",
    line: "A real room or street behind it, ready for your homepage",
    name: "In a nice place",
    verb: "Make",
    which: "Choose the products to show in a place",
    tries: 1,
    question: {
      label: "Where?",
      several: false,
      usual: ["used"],
      own: "Another place",
      options: [
        {
          value: "used",
          label: "Where people use it",
          words: "in the place where people use it, at home or outside, whichever suits it",
        },
        {
          value: "window",
          label: "Wooden table by a window",
          words: "on a light wooden table by a window, in soft morning light",
        },
        { value: "marble", label: "Marble counter", words: "on a light marble counter, bright and clean" },
        { value: "nature", label: "Outside in nature", words: "outside in nature, in warm evening light" },
        { value: "city", label: "City street", words: "on a quiet city street, in soft daylight" },
        {
          value: "studio",
          label: "Studio, one calm color",
          words: "in a studio, in front of a wall in one calm color that suits it",
        },
      ],
    },
    hint: "linen tablecloth, a few olives",
  },
  season: {
    group: "more",
    title: "I need a season or holiday look",
    line: "The same scene for every product, ready for the next holiday",
    name: "Season look",
    verb: "Make",
    which: "Choose the products for the season",
    tries: 1,
    question: {
      label: "Which one?",
      several: false,
      usual: [nextSeason()],
      own: "Another day or season",
      options: SEASONS.map(({ value, label, words }) => ({ value, label, words })),
    },
    hint: "darker pink, no hearts",
  },
  banner: {
    group: "more",
    title: "I need a banner or a sale image",
    line: "Your words, spelled right, on a picture for your homepage or a post",
    name: "Banner",
    verb: "Make",
    thing: "banner",
    which: "Choose a product to show on it",
    tries: 0,
    says: "Winter Sale 30% Off",
    question: {
      label: "Which shape?",
      several: false,
      usual: ["wide"],
      own: "",
      options: [
        { value: "wide", label: "Wide, for the homepage", words: "a wide banner for the homepage" },
        { value: "square", label: "Square, for a post", words: "a square image for a post" },
        { value: "story", label: "Tall, for a story", words: "a tall image for a story" },
      ],
    },
    hint: "snowy, dark blue",
  },
  color: {
    group: "more",
    title: "It comes in other colors",
    line: "The same photo in each color you sell",
    name: "Another color",
    verb: "Make",
    which: "Choose the product that comes in other colors",
    tries: 1,
    question: {
      label: "Which colors?",
      several: true,
      usual: [],
      own: "Another color",
      options: ["black", "white", "navy blue", "forest green", "red", "beige", "gray", "pink"].map((color) =>
        plain(color),
      ),
    },
    hint: "keep the straps brown",
  },
  print: {
    group: "print",
    title: "I need the print file",
    line: "The design from a photo of your product, or a new version of it, 4500 x 5400, clear background",
    name: "Print file",
    verb: "Make",
    thing: "print file",
    which: "Choose a photo of your printed product",
    tries: 0,
    question: {
      label: "Which one?",
      several: true,
      usual: ["same"],
      own: "",
      options: [
        { value: "same", label: "The same design", words: "" },
        // ImagenHub keeps the subject and the words, and draws a new layout and style.
        { value: "new", label: "A new version of it", words: "" },
      ],
    },
  },
  design: {
    group: "print",
    title: "I want my design on other products",
    line: "The print from one photo on mugs, shirts, totes and more",
    name: "Design on a product",
    verb: "Make",
    which: "Choose a photo that shows the design",
    tries: 0,
    question: {
      label: "On which products?",
      several: true,
      usual: ["mug", "tee"],
      own: "Another product",
      options: [
        { value: "mug", label: "White mug", words: "a plain white ceramic mug" },
        { value: "tee", label: "White T-shirt", words: "a plain white cotton T-shirt" },
        { value: "black-tee", label: "Black T-shirt", words: "a plain black cotton T-shirt" },
        { value: "tote", label: "Canvas tote", words: "a natural canvas tote bag" },
        { value: "hoodie", label: "Gray hoodie", words: "a plain heather gray hoodie" },
        { value: "poster", label: "Framed poster", words: "a poster in a thin black frame" },
        { value: "case", label: "Phone case", words: "a plain white phone case" },
        { value: "pillow", label: "Throw pillow", words: "a plain white throw pillow" },
      ],
    },
    hint: "print it smaller",
  },
} satisfies Record<string, Entry>;

export type Problem = keyof typeof PROBLEMS;

export const problemOf = (id: Problem): Entry => PROBLEMS[id];

export const isProblem = (value: unknown): value is Problem =>
  typeof value === "string" && Object.hasOwn(PROBLEMS, value);

export interface Solve {
  kind: "solve";
  id: Problem;
  name: string;
  finish: Finish;
  // The merchant's own words. They come on top of the recipe, never in place of it.
  more: string;
  // The words on a banner.
  says?: string;
  // The second way for the same problem, for when the first one did not work out.
  other: boolean;
  careful: boolean;
}

// What is known about one photo. The page looks at it first, so that each one gets the way that suits it.
export interface Asked extends Seen {
  title: string;
  part?: string;
  wide?: number;
  tall?: number;
  // Too small to be set on a large picture as it is.
  small?: boolean;
  // A banner without a product.
  bare?: boolean;
}

export interface Recipe {
  steps: Step[];
  prompt: string;
}

const CLEAN =
  "Make a clean product photo from this photo. Show only the product, whole. Take away everything that is not part of it: what it stands or hangs on, hands and arms, hangers, stands, clips, props, price tags, sale badges, borders, and text or logos added on top of the photo. Where one of them covered the product, complete it so that it looks natural. Keep the side and the angle of the photo. Plain light gray background, soft even light, true colors.";
const LISTED =
  "Make the main photo of this product for Google Shopping and marketplaces from this photo. Show only the product, whole, in the middle, filling about 85 percent of the picture. Take away everything that is not part of it: what it stands or hangs on, hands and arms, hangers, stands, clips, props, price tags, sale badges, borders, watermarks, and text or logos added on top of the photo. Where one of them covered the product, complete it so that it looks natural. Keep the side and the angle of the photo. The background is pure white, #FFFFFF, in every corner, with no shadow, no gradient and no reflection. Soft even light, true colors.";
const SMOOTH =
  "Make a catalog photo for an online store from this photo. Show only the product, whole, straight from the front. Smooth out creases and folds. Soft even light, true colors, plain light gray background. If it is something to wear, show it filled out as if worn, with no person, hanger or mannequin visible.";
const SHARP =
  "This product photo is small, blurry or badly compressed. Make the same photo again, sharp and clear, as if it was taken with a good camera. Same product, same position, same angle, same crop, same background. Bring back the fine texture of the material and clean edges. Do not add or move anything.";
const RESTORE = "The photo is small or blurry: bring back clean edges and the fine texture of the material.";
const KEEP =
  "Keep the product exactly as it is in the photo: same shape, colors, material, printed text, logo and details.";
const CLOSELY = "Look closely at the photo first, and copy every detail of the product.";

const PRINT_CREDITS = 22;

// What marketplaces ask for: pure white, no shadow, and the product on about 85% of the picture.
const MARKET: Finish = { back: "white", color: "#FFFFFF", shadow: "no", size: "square", margin: 7 };

const sentence = (words: string) => {
  const said = words.trim().replace(/[.\s]+$/, "");
  return said && `${said[0].toUpperCase()}${said.slice(1)}.`;
};

export const answerOf = (id: Problem, part = ""): Option | undefined =>
  problemOf(id).question?.options.find((option) => option.value === part);

const onOwn: Problem[] = ["background", "match", "covered", "text", "rejected", "creased"];

// The product ends up alone on the store's background.
export const isAlone = (id: Problem) => onOwn.includes(id);

export const finishOf = (work: Solve): Finish => (work.id === "rejected" ? MARKET : work.finish);

// Cut out and set on a background, so the product keeps its own pixels. A small photo has too few of them.
const cutsOut = (work: Solve, { small }: Partial<Asked>) =>
  ["background", "match", "rejected"].includes(work.id) && !work.other && !small;

export const draws = (work: Solve, asked: Partial<Asked> = {}) =>
  !cutsOut(work, asked) && work.id !== "print" && !(work.id === "small" && work.other);

const SHAPED: Record<string, Shape> = { wide: "16:9", square: "1:1", story: "9:16" };

function bannerOf(work: Solve, { title, part = "wide", bare }: Asked): Recipe {
  const what = answerOf(work.id, part)?.words ?? answerOf(work.id, "wide")!.words;
  const words = work.says?.trim();
  const said = words
    ? `The only text on it is exactly: "${words}". Large, clear, well-spaced letters in one clean typeface, spelled exactly like that, with no other words, logos or buttons.`
    : "No text on it. Leave calm, empty room for text.";
  const scene = bare
    ? "A calm background that suits the words, with a few simple props to one side and room around the text."
    : "The product from the photo is on one side, whole, sharp and large, and the text is on the other side with room around it. A calm background in colors that suit the product.";
  return {
    steps: [letter(SHAPED[part] ?? "16:9", !bare, work.careful ? "high" : "medium")],
    prompt: [
      `Make ${what} of an online store.`,
      said,
      scene,
      "Soft light, modern and tidy, like the banner of a well-known brand.",
      sentence(work.more),
      !bare && title && `The product is ${title}.`,
      !bare && KEEP,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

export function recipeOf(work: Solve, asked: Asked): Recipe {
  const { title, part = "", stands, busy, light, small, wide, tall } = asked;
  const finish = finishOf(work);
  // Cleaning a photo up needs little thinking. A new scene needs more.
  const [plainly, well] = work.careful ? (["medium", "high"] as const) : (["low", "medium"] as const);
  const same = nearestRatio(wide, tall);
  const shape = finish.size === "same" ? same : SIZES[finish.size].ratio;
  const answer = (own: string) => answerOf(work.id, part)?.words ?? own;
  const say = (recipe: string, about = `The product is ${title}.`, keep = KEEP) =>
    [recipe, sentence(work.more), title && about, work.careful && CLOSELY, keep].filter(Boolean).join(" ");
  const onLook = (recipe: string): Recipe => ({
    steps: tidySteps(draw(finish.size === "same" ? same : "1:1", plainly), finish, stands),
    prompt: say(small ? `${recipe} ${RESTORE}` : recipe),
  });
  const scene = (recipe: string): Recipe => ({ steps: [draw(shape, well)], prompt: say(recipe) });

  switch (work.id) {
    case "background":
    case "match":
      return cutsOut(work, asked)
        ? { steps: finishSteps(finish, { stands, busy, light }), prompt: "" }
        : onLook(CLEAN);
    case "rejected":
      // Google wants AI pictures to say so inside the file. The editor's steps take that label out, so
      // nothing follows after a drawing.
      return cutsOut(work, asked)
        ? { steps: finishSteps(finish, { busy, light }), prompt: "" }
        : { steps: [draw("1:1", plainly)], prompt: say(small ? `${LISTED} ${RESTORE}` : LISTED) };
    case "covered":
    case "text":
      return onLook(CLEAN);
    case "creased":
      return onLook(SMOOTH);
    case "small":
      return work.other
        ? { steps: sharpenSteps(), prompt: "" }
        : { steps: [draw(same, plainly)], prompt: say(SHARP) };
    case "more":
      return scene(answer(part));
    case "person":
      return scene(
        `Take a natural photo of ${answer(part)} wearing, carrying or using this product, whichever suits it, in a place where it is used. If it is made for children or pets, the person only holds it. The product is fully visible, sharp and the center of attention. Natural light, candid pose.`,
      );
    case "place":
      return scene(
        `Take a photo of this product ${answer(`in this place: ${part}`)}. No people. The product is in the middle, whole and sharp, and the place behind it is slightly out of focus. Natural light, true colors.`,
      );
    case "season":
      return scene(
        `Place the product in this scene, as a photo for an online store: ${answer(floor("plain", `in a color that is typical of ${part}, two or three small props of ${part} on the floor to the right`))}. The product is in the middle, whole and sharp, and about three quarters as tall as the picture. Eye-level camera. Nothing else in the picture and no added text, so that every product of the set gets the same scene.`,
      );
    case "banner":
      return bannerOf(work, asked);
    case "color":
      return {
        steps: [draw(same, well)],
        prompt: say(
          `Change only the color of the product to ${answer(part)}. Keep its shape, material, texture, stitching, metal parts, printed text, logo, shadows and the background exactly the same.`,
          `The product is ${title}.`,
          "",
        ),
      };
    case "design":
      return {
        steps: [draw(shape, well)],
        prompt: say(
          `Take the printed design from the product in the photo and print it on ${answer(`this product: ${part}`)}. Copy the design exactly: same drawing, colors, letters and layout, without creases or shadows of the old product. Show only the new product, whole, on a plain light gray background, soft even light, as a photo for an online store.`,
          "",
          "",
        ),
      };
    case "print":
      return { steps: [], prompt: "" };
  }
}

export const priceOfSolve = (work: Solve, asked: Asked): number =>
  work.id === "print" ? PRINT_CREDITS : priceOfSteps(recipeOf(work, asked).steps);

// "Make a wide banner that says Winter Sale 30% Off" is a banner, and the words on it are known.
export function bannerIn(wish: string): { says: string; more: string } | null {
  if (!/\b(banner|(header|hero|sale) (image|picture))\b/i.test(wish)) return null;
  const told =
    wish.match(/["“]([^"“”]{2,120})["”]/) ??
    wish.match(/\b(?:says?|saying|reads?|reading|with the (?:text|words))\b:?\s+(.{2,120}?)[\s.]*$/i);
  if (!told) return { says: "", more: wish };
  const rest = wish.replace(told[0], "").trim();
  // "Make a wide banner that" says nothing new, and a longer rest does.
  return { says: told[1].trim(), more: rest.length > 40 ? rest : "" };
}

// Prices differ from photo to photo, so a card shows the lowest and the highest.
const KINDS: Partial<Asked>[] = [
  {},
  { light: true },
  { busy: true },
  { busy: true, light: true },
  { small: true },
];

function kindsOf(id: Problem): Partial<Asked>[] {
  if (isAlone(id)) return KINDS.flatMap((kind) => [kind, { ...kind, stands: true }]);
  if (id === "banner") return Object.keys(SHAPED).flatMap((part) => [{ part }, { part, bare: true }]);
  return [{}];
}

export function pricesOf(work: Solve): [low: number, high: number] {
  const all = kindsOf(work.id).map((kind) => priceOfSolve(work, { title: "", ...kind }));
  return [Math.min(...all), Math.max(...all)];
}

export interface Remedy {
  label: string;
  work: Solve;
}

// What to do when a result is not right, as one press.
export function remediesFor(work: Solve, asked: Partial<Asked> = {}): Remedy[] {
  const with_ = (label: string, change: Partial<Solve>): Remedy => ({ label, work: { ...work, ...change } });
  if (work.id === "print") return [with_("Try it again", {})];
  if (work.id === "banner")
    return [with_("Show me another one", {}), with_("The words are wrong", { careful: true })];
  if (work.id === "small") {
    return work.other
      ? [with_("Still blurry, draw it sharp", { other: false })]
      : [
          with_("The product changed, only enlarge it", { other: true }),
          with_("Look closer at the details", { careful: true }),
        ];
  }
  const { finish } = work;
  const shadow =
    !isAlone(work.id) || work.id === "rejected" || finish.back === "clear"
      ? []
      : shaded(finish, asked.stands)
        ? [with_("No shadow", { finish: { ...finish, shadow: "no" } })]
        : [with_("Add a soft shadow", { finish: { ...finish, shadow: "yes" } })];
  if (cutsOut(work, asked)) {
    return [with_("Something is left, missing or blurry", { other: true }), ...shadow];
  }
  return [with_("The product changed", { careful: true }), with_("Show me another one", {}), ...shadow];
}
