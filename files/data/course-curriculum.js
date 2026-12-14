(() => {
  "use strict";
  const words = ("as all ask add sad dad lad fall hall half flag glad glass alas flask flash " +
    "dill fill hill skill salad sail fail head heel heal hide held idea slide side seal sale " +
    "life field ride lies rise rule sure lure read red deer dial drill fair aid file fired " +
    "tree true tire try hurt type dry say wait way wire word wood slow wool owl " +
    "quiet quite power poet water write outer often whole wolf path sharp post shop " +
    "move love wave value have very over time more home motor movie river " +
    "can clean code cone open noon one line nice rain train man name note menu " +
    "extra box text buzz zebra fox quick brown jumps lazy dog clean useful keyboard makes").split(" ");
  const plans = [
    ["English Letters Mastery", [
      ["F & J · Home anchors","fj"], ["D & K · Middle fingers","dk"], ["S & L · Ring fingers","sl"],
      ["A & ; · Pinky anchors","a;"], ["G & H · Center reach","gh"], ["E & I · Vowels","ei"],
      ["R & U · Top-row index","ru"], ["T & Y · Center reach","ty"], ["W & O · Top-row ring","wo"],
      ["Q & P · Top-row pinky","qp"], ["V & M · Bottom-row index","vm"], ["C & N · Bottom row","cn"],
      ["X, B & Z · Full alphabet","xbz"]
    ]],
    ["Capitalization & Numbers", [
      ["Left Shift · Right-hand capitals","HJKLUIOPNM",["John","June","Kim","Liam","Open"]],
      ["Right Shift · Left-hand capitals","ASDFGQWERT",["Ada","Sage","Grace","Ruby","West"]],
      ["Mixed-case sentences & names","BCVXYZ.",["Ada and Lin write clean code.","Julia opens a new file.","Grace reads the test."]],
      ["4, 5, 6 & 7 · Index digits","4567",["Port 4545","Version 5.6","Room 7674"]],
      ["2, 3, 8 & 9 · Middle & ring","2389",["Stage 28","Build 3928","Release 8.9"]],
      ["1 & 0 · Pinky digits","10",["Code 101","Page 10","Node 100"]],
      ["Dates, IPs & full number row","",["2026","127.0.0.1","8080","12.10.2004"]],
      ["Alphanumeric & CamelCase","",["userId42","HTTP200","NodeJS22","maxCount9"]]
    ]],
    ["Coding Symbols & Developer Syntax", [
      ["Parentheses & underscores","()_",["main()","make_id()","snake_case","get_user()"]],
      ["Braces & semicolons","{};",["{}","return 0;","int main() { return 0; }"]],
      ["Brackets & colons","[]:",["items[0]","a[1:4]","{user: 42}"]],
      ["Assignment & comparison","=!<>",["x = 5","x == 0","x !== y","n <= m"]],
      ["Arrows & arithmetic","-+*/%",["x => x + 1","node->next","i % 2","n / 10"]],
      ["Logical & bitwise","&|^?",["x && y","a || b","!ready","x ^ y","x ? y : z"]],
      ["Strings, quotes & paths","'\"\`\\\\@#$",['"hello"',"user_name","@Override","'C:\\\\tmp'"]],
      ["Full code patterns",",",["print(len(items))","const next = x => x + 1;","std::vector<int> values{1, 2};","int n = (int) Math.max(2, 3);"]]
    ]]
  ];
  const unique = text => [...new Set(text)];
  const repeat = (keys, count, offset = 0) => Array.from({length:count}, (_, i) => keys[(i + offset) % keys.length]).join("");
  const phrase = (items, count, offset = 0) => Array.from({length:count}, (_,i) => items[(i + offset) % items.length]).join(" ");
  const leftKeys = "`~12345!@#$%qwertasdfgzxcvb";
  const commonPairs = "th he in er an re on at en nd es or te ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra".split(" ");
  const commonTriples = "the and ing ion tio ent ere her for tha nth int ere ter est ers ati hat ate all eth hes ere".split(" ");
  let unlocked = "";
  window.TyperoCurriculum = plans.map(([title, units], ai) => ({
    title,
    units: units.map(([name, added, examples], ui) => {
      const old = unique(unlocked);
      unlocked = unique(unlocked + added).join("");
      const keys = unique(added || (examples || []).join("").replace(/ /g,"") || unlocked);
      const allowed = unique(unlocked);
      const focus = ui===7 && ai===2 ? unique(added + ",:[]{}()=+<>;") : keys.slice(0,12);
      const isLeft = ch => leftKeys.includes(ch.toLowerCase());
      const left = focus.filter(isLeft);
      const right = focus.filter(ch=>!isLeft(ch));
      if(!left.length)left.push(...old.filter(isLeft).slice(-4));
      if(!right.length)right.push(...old.filter(ch=>!isLeft(ch)).slice(-4));
      const rhythm = left.length && right.length
        ? focus.map((_,i) => repeat(left,1,i)+repeat(right,1,i)+repeat(left,1,i+1)+repeat(right,1,i+1))
        : focus.map((_,i)=>repeat(focus,4,i));
      const valid = item => [...item].every(ch => ch===" " || allowed.includes(ch));
      const used = (examples || words.filter(word => [...word].some(ch => focus.includes(ch)))).filter(valid);
      const includesFocus = item => [...item].some(ch => focus.includes(ch));
      const pairs = focus.map((ch, i) => ch + (old.length ? old[(i + ui) % old.length] : focus[(i+1)%focus.length]));
      const trigrams = pairs.map((pair,i) => pair + focus[(i+1)%focus.length]);
      const grams = size => {
        const fromContext = used.flatMap(item => Array.from({length:Math.max(0,item.length-size+1)},(_,i)=>item.slice(i,i+size)));
        const common = ai===0?(size===2?commonPairs:commonTriples):[];
        const ranked = [...new Set([...common,...fromContext])].filter(item=>valid(item)&&includesFocus(item)&&!item.includes(" "));
        return ranked.length ? ranked.concat(size===2?pairs:trigrams) : size===2?pairs:trigrams;
      };
      const bigrams=grams(2), triples=grams(3);
      const samples = used.length ? used : [...pairs, ...trigrams];
      const tasks = [];
      function add(label, items, count, offset=0) { tasks.push({ label, text: phrase(items,count,offset) }); }
      add("Isolate the new keys", focus.map(ch=>ch.repeat(3)), 8);
      add("Hold a steady rhythm", focus.map(ch=>ch.repeat(2)), 11, 1);
      add("Build the anchor", focus.map((ch,i)=>ch.repeat(2)+focus[(i+1)%focus.length]), 9, 2);
      add("Alternate hands", rhythm, 8);
      add("Reverse the sequence", rhythm.map(group=>[...group].reverse().join("")), 8, 1);
      add("Switch directions", rhythm, 9, 2);
      add("Cumulative pairs", bigrams, 12);
      add("Cumulative triples", triples, 10, 1);
      add("Mix pairs and triples", bigrams.slice(0,8).concat(triples.slice(0,8)), 13, 2);
      add(used.length ? (ai===2?"Code tokens":"Real words") : "Letter patterns", samples, 8);
      add("Practice in context", samples, 9, 1);
      add("Repeat at a steady pace", samples, 10, 2);
      add("Build flow", [...samples,...pairs], 11, 1);
      add("Maintain accuracy", [...trigrams,...samples], 12, 2);
      add("Mastery checkpoint", [...samples,...trigrams,...pairs], 14, 1);
      return { id:"a"+(ai+1)+"u"+(ui+1), title:name, added:focus.join(" "), tasks };
    })
  }));
})();
