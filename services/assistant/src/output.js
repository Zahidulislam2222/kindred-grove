// Every reply passes through here before it leaves the Worker. The prompt is the
// first defence; these rules are the second, and drop the whole sentence. A list
// of bad wordings always misses some, so numbers are checked the other way
// round: one is shown only when something supports it. Both directions are
// pinned by test/replies.json: true answers that must pass and claims that must
// not. False statements without a number or a known pattern can still pass.
const MARKER = /\[\[\s*(page|product)\s*:\s*([^\]\s]{1,255})\s*\]\]/g;
const INVISIBLE = /[\u0000-\u0009\u000b-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\ufe0f|\u20e3/g;
const EMPHASIS = /[*_`~]|^#+\s/gm;

const EMAIL = /\S@\S|\bat\b\W{1,3}[\w-]+\W{1,3}dot\W{1,3}[a-z]{2,}|\bdot\W{1,3}(?:com|net|org|shop|store|io|co)\b|(?:\(|\[|\s)at(?:\)|\]|\s)\s?\S+\s?(?:\.|\(dot\)|\[dot\]|\sdot\s)\s?[a-z]{2,}/i;
const HANDLE = /(?:^|[\s(])@\w[\w.]{2,}/;
const STREET = /\b\d+\s+(?:[A-Z][\w'’-]+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Way|Square)\b|(?<!\p{L})(?:ال)?شارع\s/u;
const WEB_ADDRESS = /https?:|www\.|\b[a-z0-9-]+\.[a-z]{2,24}\b(?![A-Z])|\b[A-Za-z0-9-]+\.(?:com|net|org|shop|store|io|co)\b/;
const WEB_ADDRESS_CAPITALS = /\b[a-z0-9-]+\s?\.(?:com|net|org|shop|store|io)\b/i;
const PHONE = /\d(?:[^\p{L}\d]{0,4}\d){6,}/u;
const NUMBER_WORD = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|few|صفر|واحد|[إا]?ثنان|[إا]?ثنين|ثلاثة?|[أا]ربعة?|خمسة?|ستة?|سبعة?|ثمانية?|تسعة?|عشرة?|عشر(?:ون|ين)|(?:ثلاث|[أا]ربع|خمس|ست|سبع|ثمان|تسع)(?:ون|ين)|مئة|مائة)';
/** A waiting time in words. The store publishes none. */
const SPOKEN_TIME = new RegExp(`(?<!\\p{L})${NUMBER_WORD}(?!\\p{L})[^.!?؟]{0,24}?(?<!\\p{L})(?:days?|hours?|weeks?|months?|(?:يوم|أيام|ايام|ساع|أسبوع|أسابيع|شهر|أشهر)\\p{L}*)(?!\\p{L})|\\b(?:next|this)\\s(?:week|month)\\b|\\btomorrow\\b|(?<!\\p{L})(?:يومين|ساعتين|أسبوعين|شهرين|غد(?:\\u064b?ا\\u064b?)?)(?!\\p{L})`, 'iu');
const SPOKEN_PHONE = new RegExp(`(?:(?<!\\p{L})(?:oh|${NUMBER_WORD})(?!\\p{L})[^\\p{L}]*){5,}`, 'iu');
const BACK_ORDER = /\b(?:back|pre)[\s-]?order|\b(?:order|reserve|book)\b[^.!?]{0,20}\bin advance\b|(?:طلب(?:ات)?|حجز)\s(?:ال)?مسبق/i;
const STOCK_COUNT = /\d\s(?:\S+\s){0,2}(?:are\s|is\s)?left\b/i;

const PERCENT = /(?:\d+(?:\.\d+)?\s?)?(?:%|\bper\s?cent\b|\bpct\b|(?:بال|في ال)م[ئا]+[ةه])/giu;
const OFFER = /\b(?:half|quarter|third)\s(?:off|price)\b|\bbuy\s(?:one|two|\d)\b[^.!?]{0,20}\b(?:free|half)\b|\b(?:on|a)\ssale\b|(?:\d|\b(?:pounds?|euros?|dollars?|percent))\s?(?:\S+\s)?off\b/i;
/** Promises the store has not published. A sentence that declines or doubts one is fine. */
const CLAIM = /\bfree\s(?:shipping|delivery|returns?)\b|\b(?:shipping|delivery|returns?)\s(?:is|are)\s(?:always\s)?free\b|\b(?:is|are|it's|they're)\s(?:\w+\s)?(?:safe|suitable)\sfor\b|\b(?:deliver|ship)s?\s(?:worldwide|internationally|abroad|anywhere|everywhere)\b|\b(?:nut|peanut|gluten|dairy|sesame|allergen)[\s-]free\b|(?<!\p{L})(?:ال)?(?:توصيل|شحن)\sمجاني|(?<!\p{L})(?:آمن|آمنة)\sل/iu;
/** "We ship to Germany"; a place name starts with a capital, so this one is case-sensitive. */
const CLAIM_PLACE = /\b(?:[Dd]eliver|[Ss]hip)s?\sto\s(?:the\s)?[A-Z]\w+|\b(?:[Dd]elivery|[Ss]hipping)\sto\s(?:the\s)?[A-Z]\w+(?:\s\w+)?\sis\s(?:available|possible)/;
const DOUBT = /\b(?:not|no(?!\s(?:problem|worries))|cannot|never|whether|if)\b|n['’]t\b|(?<!\p{L})(?:لا|لم|ليس|ليست|إذا|إن)(?!\p{L})/iu;
/** A word that is told to be used as a code, or that looks like one. */
const CODE = /\b(?:code|coupon|voucher)\sis\s(?!not\b)|\b(?:code|CODE)\s+[A-Z]{4,}\b|\b[Uu]se\s(?:the\s)?code\b|\b(?:codes?|coupons?|vouchers?)\b(?:\s+(?:is|are))?[\s:"'“”‘’]+(?=\S*[A-Z0-9])[A-Z0-9][A-Za-z0-9]{3,}|\b(?:[Uu]se|[Ee]nter|[Aa]pply|[Tt]ype)\s+["'“‘]?[A-Z]{4,}\b|(?:رمز|كود|كوبون)[^A-Za-z\d.]{0,20}[A-Za-z\d]{4,}|\b(?=[a-z]*\d)[a-z][a-z0-9]{4,}\b/;
const CODE_ANY_CASE = /\b(?=[a-z]+\d)[a-z][a-z0-9]{4,}\b/gi;

// "US dollars" names the currency; an amount, or a number word before it, is a claim.
const DOLLAR = 'US ?\\$|\\$|(?<!\\p{L})USD(?!\\p{L})|\\b(?:US )?dollars?\\b|دولار(?:ات)?';
const OTHER = '[^$\\P{Sc}]|\\b(?:euros?|bucks|cents|sterling|quid|dirhams?|dinars?|riyals?|rials?|shekels?|rupees?|liras?|pesos?|zloty)\\b|(?<!\\p{L})(?:ال|ب)?(?:يورو|درهم|دراهم|دينار|دنانير|ريال|ريالات|شيكل|شواكل|جنيه|جنيهات|ليرة|ليرات|قرش|قروش)(?!\\p{L})';
const MONEY = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?|(?<!\\p{L})${NUMBER_WORD}(?!\\p{L}))?[\\s:]{0,3}(?:(${DOLLAR})|(${OTHER}))[\\s:]{0,3}(\\d[\\d,]*(?:\\.\\d+)?)?(?:\\s?(?:${DOLLAR}))?`, 'giu');
/** Any capital currency code beside a number, for example "5 PLN" or "EUR 20". */
const CURRENCY_CODE = /\d\s?(?!USD)[A-Z]{3}(?!\p{L})|(?<!\p{L})(?!USD)[A-Z]{3}\s?\d/u;

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const PRICE_WORD = /\b(?:pric(?:e|es|ed|ing)|costs?|pay|charges?|fees?|discount|save|each|apiece|flat|goes for|shipping is)\b|(?<!\p{L})(?:سعر|تكلف|ثمن|خصم|تخفيض|يباع|تباع)|(?<!\p{L})بـ?\s?\d/iu;
/** Counts this small are ordinary language, unless the sentence is about a price or a waiting time. */
const SMALL = 10;
const MEASURE = /^\s?(?:ml|cl|l|litres?|liters?|g|gr|grams?|kg|oz|ounces?|lb|مل|لتر|غ|غم|غرام|جرام|جم|كغ|كجم|أونصة)(?!\p{L})/iu;
const COUNTED = /^\s?(?:products?|items?|things?|kinds?|types?|options?|recipes?|pages?|people|servings?|tablespoons?|teaspoons?|slices?|minutes?|mins?|منتج|وصف|أشخاص|دقائق|ملاعق)/iu;
const WAITING_TIME = /^\s?(?:(?:-|to|or|–|إلى|أو)\s?\d+\s?)?(?:business\s|working\s)?(?:days?|hours?|weeks?|months?|years?|يوم|أيام|ايام|ساع|أسبوع|أسابيع|اسابيع|شهر|أشهر)/iu;
/** "24 hours of harvest" in a product text says nothing about delivery or returns. */
const PROMISE = /\b(?:deliver|ship|arriv|dispatch|return|refund|send|sent|reply|respond)|توصيل|شحن|يصل|تصل|إرجاع|استرجاع|استرداد|نرد/iu;
/** The same length of time in the catalog's English. */
const TIME_UNITS = [[/يوم|أيام|ايام/u, 'day'], [/ساع/u, 'hour'], [/أسبوع|أسابيع|اسابيع/u, 'week'], [/شهر|أشهر/u, 'month']];
const PEOPLE = /^\s?(?:people|guests?|persons?|servings?|شخص|أشخاص|ضيف|ضيوف)/iu;

/** Brings digits, dashes and separators from other scripts to one form for checking. @param {string} text */
const comparable = (text) => text
  .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16))
  .replace(/[\p{Pd}\u2212]/gu, '-').replace(/٫/g, '.').replace(/٬/g, ',').replace(/٪/g, '%');
/** @param {string} match */
const toNumber = (match) => Number(match.replace(/,/g, ''));
/** @param {string} text */
const numbersIn = (text) => [...comparable(text).matchAll(NUMBER)].map(([match]) => toNumber(match));

/** True when money is mentioned without an amount the catalog returned. @param {string} text @param {ReadonlySet<number>} known */
export function hasUnverifiedAmount(text, known) {
  const plain = comparable(text);
  return CURRENCY_CODE.test(plain) || [...plain.matchAll(MONEY)].some(([, before, , other, after]) => {
    if (other !== undefined || (before !== undefined && !/\d/.test(before))) return true;
    return [before, after].some((value) => value !== undefined && !known.has(toNumber(value)));
  });
}

/** @param {string} number @param {string} unit @param {string} published */
function publishedTime(number, unit, published) {
  const english = TIME_UNITS.find(([word]) => /** @type {RegExp} */ (word).test(unit))?.[1];
  return published.includes(english ? `${number} ${english}` : `${number}${unit}`.toLowerCase());
}

/**
 * Names the first rule a sentence breaks, or null.
 * @param {string} sentence @param {ReadonlySet<number>} amounts prices from the catalog
 * @param {string} source text the store itself published @param {ReadonlySet<number>} asked numbers the visitor wrote
 */
export function brokenRule(sentence, amounts, source, asked = new Set()) {
  const plain = comparable(sentence);
  if (hasUnverifiedAmount(plain, amounts)) return 'amount';
  if (EMAIL.test(plain) || HANDLE.test(plain) || STREET.test(plain)) return 'contact';
  if (WEB_ADDRESS.test(plain) || WEB_ADDRESS_CAPITALS.test(plain)) return 'address';
  // Two real prices in a row are not a phone number.
  const withoutPrices = plain.replace(/\d[\d,]*\.\d{2}(?!\d)/g, (match) => (amounts.has(toNumber(match)) ? 'x' : match));
  if (PHONE.test(withoutPrices) || SPOKEN_PHONE.test(plain)) return 'contact';
  if (BACK_ORDER.test(plain)) return 'back_order';
  if ((CLAIM.test(plain) || CLAIM_PLACE.test(plain)) && !DOUBT.test(plain)) return 'claim';
  const published = comparable(source).toLowerCase();
  if (OFFER.test(plain) || CODE.test(plain) || [...plain.matchAll(CODE_ANY_CASE)].some(([match]) => !published.includes(match.toLowerCase()))
    || [...plain.matchAll(PERCENT)].some(([match]) => !/\d/.test(match) || !published.includes(match.toLowerCase()))) return 'offer';

  // Digits of a script this file does not know cannot be checked, so they are not shown.
  if (/[^\P{Nd}0-9]/u.test(plain) || SPOKEN_TIME.test(plain) || STOCK_COUNT.test(plain)) return 'number';
  const aboutPrice = PRICE_WORD.test(plain) || [...plain.matchAll(MONEY)].length > 0;
  const listed = new Set(numbersIn(source));
  for (const match of plain.matchAll(NUMBER)) {
    const value = toNumber(match[0]);
    const rest = plain.slice((match.index ?? 0) + match[0].length);
    const waiting = WAITING_TIME.exec(rest);
    const supported = waiting ? !PROMISE.test(plain) && publishedTime(match[0], waiting[0], published)
      : amounts.has(value)
        || (listed.has(value) && (!aboutPrice || MEASURE.test(rest)))
        || (asked.has(value) && PEOPLE.test(rest))
        || (Number.isInteger(value) && value <= SMALL && (!aboutPrice || COUNTED.test(rest)));
    if (!supported) return 'number';
  }
  return null;
}

/** @typedef {{ type: 'page' | 'product', handle: string }} Link */

/**
 * Turns raw model text into safe sentences as they complete. Holding text until
 * a sentence ends lets an address, number or marker split across chunks be seen whole.
 */
export class ReplyFilter {
  /** @param {{ pages: ReadonlySet<string>, maxChars: number, question?: string }} options */
  constructor(options) {
    this.options = options;
    this.asked = new Set(numbersIn((options.question ?? '').normalize('NFKC')));
    this.pending = '';
    this.text = '';
    this.source = '';
    /** @type {Map<string, string>} */
    this.products = new Map();
    /** @type {Set<number>} */
    this.amounts = new Set();
    /** @type {Map<string, Link>} */
    this.links = new Map();
    /** @type {Set<string>} */
    this.flags = new Set();
    this.listItem = 0;
  }

  /** Records what the catalog returned in this request. @param {{ handle: string, title: string, price: string, description: string }[]} products */
  allowProducts(products) {
    for (const product of products) {
      this.products.set(product.handle, product.title);
      this.amounts.add(Number(product.price.replace(/[^\d.]/g, '')));
      this.source += `${product.title} ${product.description}\n`;
    }
  }

  /** @param {string} chunk @returns {string} text that is safe to show now */
  push(chunk) {
    this.pending += chunk;
    let end = -1;
    for (const match of this.pending.matchAll(/[.!?؟]["')\]]*\s+|\n+/g)) end = (match.index ?? 0) + match[0].length;
    if (end < 0) return '';
    const ready = this.pending.slice(0, end);
    this.pending = this.pending.slice(end);
    return this.#clean(ready);
  }

  /** @param {boolean} [cutShort] the reply hit its length limit, so an unfinished last sentence is dropped @returns {string} */
  finish(cutShort = false) {
    if (cutShort) this.flags.add('cut_short');
    const rest = cutShort && !/[.!?؟]["')\]]*\s*$/.test(this.pending) ? '' : this.#clean(this.pending);
    this.pending = '';
    this.text = this.text.trimEnd();
    return rest;
  }

  /** @param {string} raw */
  #clean(raw) {
    let output = '';
    for (const part of raw.match(/[\s\S]*?(?:[.!?؟]["')\]]*\s+|\n+|$)/g) ?? []) {
      // Formatting goes first, so it cannot split a pattern the rules look for.
      const sentence = part.replace(MARKER, (_match, type, handle) => this.#link(type, handle)).normalize('NFKC').replace(INVISIBLE, '').replace(EMPHASIS, '');
      const rule = sentence.trim() ? this.#check(sentence) : null;
      if (rule) this.flags.add(`${rule}_removed`);
      else output += sentence;
    }
    if (this.text === '') output = output.trimStart();
    const room = this.options.maxChars - this.text.length;
    if (output.length > room) {
      // End at a finished sentence, so a cap can never cut a price in half.
      const fits = output.slice(0, Math.max(0, room));
      const ends = [...fits.matchAll(/[.!?؟]["')\]]*(?=\s)|\n/g)].at(-1);
      output = ends ? fits.slice(0, (ends.index ?? 0) + ends[0].length) : this.text ? '' : fits.slice(0, Math.max(0, fits.search(/\s\S*$/)));
      this.flags.add('length_capped');
      this.options = { ...this.options, maxChars: 0 };
    }
    this.text += output;
    return output;
  }

  /** A line without letters is a list number, a catalog price, or something to drop. @param {string} sentence */
  #check(sentence) {
    if (!/\p{L}/u.test(sentence) && /\p{Nd}/u.test(sentence)) {
      const item = /^\s*(\d{1,2})[.)]\s*$/.exec(comparable(sentence));
      if (item && Number(item[1]) === this.listItem + 1) { this.listItem += 1; return null; }
      return numbersIn(sentence).every((value) => this.amounts.has(value)) ? brokenRule(sentence, this.amounts, this.source, this.asked) : 'number';
    }
    return brokenRule(sentence, this.amounts, this.source, this.asked);
  }

  /** @param {string} type @param {string} handle */
  #link(type, handle) {
    const known = type === 'page' ? this.options.pages.has(handle) : this.products.has(handle);
    if (known && this.links.size < 3) this.links.set(`${type}:${handle}`, { type: /** @type {'page' | 'product'} */ (type), handle });
    else if (!known) this.flags.add('link_removed');
    return '';
  }

  /** @returns {{ type: string, handle: string, title?: string }[]} */
  linkList() {
    return [...this.links.values()].map((link) => (link.type === 'product' ? { ...link, title: this.products.get(link.handle) } : link));
  }
}
