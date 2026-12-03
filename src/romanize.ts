// 한글 가수 이름과 영어(로마자) 가수 이름이 같은 사람인지 대충 맞춰 보기.
// 애플 미국 스토어는 '정승환'을 'Jung Seung Hwan' 으로 적는다. 모음은 표기가 제각각이라 자음 뼈대만 비교한다.
// (화면 스크립트 src/ui/musicscript.ts 에도 같은 규칙이 있음 — 함께 고칠 것)
const INI = ["g", "g", "n", "d", "d", "r", "m", "b", "b", "s", "s", "", "j", "j", "j", "g", "d", "b", "h"];
const FIN = ["", "g", "g", "g", "n", "n", "n", "d", "r", "g", "m", "r", "r", "r", "b", "r", "m", "b", "b", "d", "d", "ng", "d", "d", "g", "d", "b", ""];

export function skeleton(name: string): string {
  let out = "";
  for (const ch of name.toLowerCase()) {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) {
      const i = c - 0xac00;
      out += INI[Math.floor(i / 588)] + FIN[i % 28];
    } else if (/[a-z]/.test(ch)) out += ch;
    else out += " ";
  }
  // 로마자의 모음 앞이 아닌 r 은 소리 안 남 (Park = 박)
  out = out.replace(/r(?![aeiouwy])/g, (m, i) => (/[a-z]/.test(name.toLowerCase()) ? "" : m));
  return out
    .replace(/\s+/g, "")
    .replace(/ch|tch/g, "j")
    .replace(/sh/g, "s")
    .replace(/k/g, "g")
    .replace(/t/g, "d")
    .replace(/p/g, "b")
    .replace(/l/g, "r")
    .replace(/[aeiouwy]/g, "")
    .replace(/(.)\1+/g, "$1");
}

/** 한글 이름과 로마자 이름이 같은 사람으로 보이는지 */
export function sameName(a: string, b: string): boolean {
  const x = skeleton(a);
  const y = skeleton(b);
  return x.length >= 3 && x === y;
}
