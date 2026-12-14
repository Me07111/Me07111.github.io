const vowels = ["a","á","e","é","i","í","o","ó","ö","ő","u","ú","ü","ű"];
const consonants = ["b","c","d","f","g","h","j","k","l","ly","m","n","p","s","r","t","v","w","q","x","y","z","cs","dz","dzs","gy","ny","sz","ty","zs"];

/* ------------------------------------------------------------------ */
/*  Shared colors + rhyme pattern store                                */
/* ------------------------------------------------------------------ */
const COLORS = [
  'rgb(255,0,0)',     // Red
  'rgb(255,158,3)',   // Orange
  'rgb(255,242,3)',   // Yellow
  'rgb(145,255,0)',   // Lime
  'rgb(140,13,2)',    // Dark Red
  'rgb(202,0,252)',   // Purple
  'rgb(250,2,180)',   // Pink
  'rgb(105,108,112)', // Gray
  'rgb(50,50,50)',
];

let syllableColorMap = new Map();
function getSyllableColor(key) {
  if (!syllableColorMap.has(key)) {
    syllableColorMap.set(key, COLORS[syllableColorMap.size % COLORS.length]);
  }
  return syllableColorMap.get(key);
}

// one bucket per rhyme finder
let rhymeStore = { start: new Map(), end: new Map(), mid: new Map() };

function resetRhymeStore() {
  rhymeStore = { start: new Map(), end: new Map(), mid: new Map() };
  syllableColorMap = new Map();
}

// keys = e.g. ["a","a","á"], text = the actual syllables (shown as example on hover)
function recordPattern(type, keys, text = "") {
  if (!keys.length) return;
  const id = keys.join("-");
  let entry = rhymeStore[type].get(id);
  if (!entry) {
    entry = { keys: keys.slice(), count: 0, examples: [] };
    rhymeStore[type].set(id, entry);
  }
  entry.count++;
  if (text && entry.examples.length < 3 && !entry.examples.includes(text)) {
    entry.examples.push(text);
  }
}

/* ------------------------------------------------------------------ */
/*  UI state + initial reset                                           */
/* ------------------------------------------------------------------ */
let wasAnalyzed = false;
let lastInputText = "";
let minMidRhymeLength = 1;
let maxMidRhymeLength = 0;
let noVowelCounter = 0;
let patternsOpen = false;

// Switch between the lyrics view and the rhyme pattern window
function setPatternView(open) {
  patternsOpen = open;
  document.getElementById('results').style.display = open ? 'none' : 'block';
  document.getElementById('pattern-window').style.display = open ? 'block' : 'none';
  document.getElementById('patterns-btn').textContent = open ? 'szöveg megtekintése' : 'rímminták';
  document.getElementById('pattern-window').scrollTop = 0;
}

// Back to the initial state: window closed, toggle button hidden
function resetPatternView() {
  patternsOpen = false;
  document.getElementById('pattern-window').style.display = 'none';
  const btn = document.getElementById('patterns-btn');
  btn.style.display = 'none';
  btn.textContent = 'rímminták';
}

document.getElementById('patterns-btn').addEventListener('click', () => {
  if (wasAnalyzed) setPatternView(!patternsOpen);
});

function clearPatternStats() {
  const ps = document.getElementById('pattern-stats');
  if (ps) ps.innerHTML = '';
}

document.getElementById('text-input').value = '';
document.getElementById('results').innerHTML = '';
document.getElementById('results').style.visibility = 'hidden';
document.getElementById('text-input').style.display = 'block';
document.querySelector(".sidebar p").innerHTML = "Statisztikák";
clearPatternStats();
resetPatternView();
// Scroll to top of the main content area
document.querySelector('.main-content').scrollTop = 0;

// Event listener for the analyze button
document.getElementById('analyze-btn').addEventListener('click', () => {
  const rawText = document.getElementById('text-input').value;
  lastInputText = rawText;
  const inputText = rawText.replace(/[^a-zA-ZáÁéÉíÍóÓöÖőŐúÚüÜűŰ\s\n]/g, '');

  minMidRhymeLength = parseInt(document.getElementById('minMidRhymeLength').value);
  maxMidRhymeLength = parseInt(document.getElementById('maxMidRhymeLength').value);
  if (minMidRhymeLength > maxMidRhymeLength) {
    maxMidRhymeLength = minMidRhymeLength + 1;
  } else if (!(maxMidRhymeLength > 0) || !(minMidRhymeLength > 0)) {
    minMidRhymeLength = 1;
    maxMidRhymeLength = 3;
  }

  parseText(inputText);
  document.getElementById('results').style.visibility = 'visible';
  wasAnalyzed = true;
  setPatternView(false); // always open on the lyrics
  document.getElementById('patterns-btn').style.display = 'block';
});

// Edit button
document.getElementById('edit-btn').addEventListener('click', () => {
  if (wasAnalyzed) {
    document.getElementById('results').innerHTML = '';
    document.getElementById('results').style.display = 'none';
    document.getElementById('text-input').style.display = 'block';
    document.querySelector(".sidebar p").innerHTML = "Statisztikák";
    clearPatternStats();
    resetPatternView();
    document.querySelector('.main-content').scrollTop = 0;
    document.getElementById('results').style.visibility = 'hidden';
    wasAnalyzed = false;
    document.getElementById('text-input').value = lastInputText;
  }
});

// Restart button
document.getElementById('restart-btn').addEventListener('click', () => {
  document.getElementById('text-input').value = '';
  document.getElementById('results').innerHTML = '';
  document.getElementById('results').style.display = 'none';
  document.getElementById('text-input').style.display = 'block';
  document.querySelector(".sidebar p").innerHTML = "Statisztikák";
  clearPatternStats();
  resetPatternView();
  document.querySelector('.main-content').scrollTop = 0;
  document.getElementById('results').style.visibility = 'hidden';
  lastInputText = "";
  wasAnalyzed = false;
});

/* ------------------------------------------------------------------ */
/*  Main analysis                                                      */
/* ------------------------------------------------------------------ */
function parseText(text) {
  resetRhymeStore();
  noVowelCounter = 0;

  const Clines = text.split("\n");
  const rhymeLineDepth = 1;
  const linesT = [];
  const lines = [];
  const LinesAndSylables = [];
  const syllableCounts = [];
  const wordCounts = [];
  const detectEndRhymes = document.getElementById('checkEndRhymes').checked;
  const detectStartRhymes = document.getElementById('checkStartRhymes').checked;
  const detectInLineRhymes = document.getElementById('checkMidRhymes').checked;
  const sylPat = [];
  const lineStarts = [0];
  const stats = new Map();
  stats.set("Rímeló szótagok", 0);
  stats.set("szótagok", 0);

  // splitting text into words, then each word into syllables (empty words are dropped)
  for (let i = 0; i < Clines.length; i++) {
    linesT[i] = Clines[i]
      .split(" ")
      .map(w => toSyllables(w.trim()))
      .filter(sylls => sylls.length > 0);
  }

  // flat syllable text per line (not word dependent)
  for (let i = 0; i < linesT.length; i++) {
    LinesAndSylables.push([]);
    for (let j = 0; j < linesT[i].length; j++) {
      linesT[i][j].forEach(syllable => LinesAndSylables[i].push(syllable));
    }
  }

  // lines
  for (let i = 0; i < linesT.length; i++) {
    lines.push(linesT[i]);
  }

  // word / syllable counts per line
  for (let i = 0; i < lines.length; i++) {
    let l = 0;
    wordCounts.push(lines[i].length);
    for (let j = 0; j < lines[i].length; j++) {
      l += lines[i][j].length;
    }
    syllableCounts.push(l);
  }

  // add rhyme data (which syllable has what vowel in it)
  for (let i = 0; i < lines.length; i++) {
    for (let j = 0; j < lines[i].length; j++) {
      for (let k = 0; k < lines[i][j].length; k++) {
        lines[i][j][k] = addRhymeData(lines[i][j][k]);
      }
    }
  }

  // syllable pattern (vowel key per syllable)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    sylPat.push([]);
    for (let j = 0; j < line.length; j++) {
      const word = line[j];
      for (let k = 0; k < word.length; k++) {
        sylPat[i].push(word[k][1]);
      }
    }
  }

  // one-dimensional highlight array + line starts
  const highlightPattern = [];
  for (let i = 0; i < sylPat.length; i++) {
    for (let j = 0; j < sylPat[i].length; j++) {
      highlightPattern.push(false);
    }
    lineStarts.push(highlightPattern.length);
  }

  const makeOffsets = () => {
    const offs = [];
    for (let d = 1; d < rhymeLineDepth + 1; d++) { offs.push(d); offs.push(-d); }
    return offs;
  };

  /* ---------------- START RHYMES ---------------- */
  if (detectStartRhymes) {
    for (let i = 0; i < sylPat.length; i++) {
      const line = sylPat[i];
      const matchedKeys = [];
      let matchedText = "";
      let linesToCheck = makeOffsets();

      for (let j = 0; j < line.length; j++) {
        const syl = line[j];
        let doesRhyme = false;
        linesToCheck = linesToCheck.filter(off => {
          const other = sylPat[i + off];
          const ok = other !== undefined && other[j] === syl;
          if (ok) doesRhyme = true;
          return ok; // drop neighbours that stopped matching
        });
        if (!doesRhyme) break;
        highlightPattern[lineStarts[i] + j] = true;
        matchedKeys.push(syl);
        matchedText += LinesAndSylables[i][j] ?? "";
      }
      recordPattern("start", matchedKeys, matchedText);
    }
  }

  /* ---------------- END RHYMES ---------------- */
  if (detectEndRhymes) {
    for (let i = 0; i < sylPat.length; i++) {
      const line = sylPat[i].slice().reverse();
      const matchedKeys = [];
      let matchedText = "";
      let linesToCheck = makeOffsets();

      for (let j = 0; j < line.length; j++) {
        const syl = line[j];
        let doesRhyme = false;
        linesToCheck = linesToCheck.filter(off => {
          const other = sylPat[i + off];
          const ok = other !== undefined && other.slice().reverse()[j] === syl;
          if (ok) doesRhyme = true;
          return ok;
        });
        if (!doesRhyme) break;
        const pos = line.length - j - 1;
        highlightPattern[lineStarts[i] + pos] = true;
        matchedKeys.push(syl);
        matchedText = (LinesAndSylables[i][pos] ?? "") + matchedText;
      }
      // collected back to front, so flip to reading order
      recordPattern("end", matchedKeys.reverse(), matchedText);
    }
  }

  /* ---------------- IN-LINE (MID) RHYMES ---------------- */
  if (detectInLineRhymes) {
    const starts = [];
    const combined = [];
    const texts = [];
    for (const off of [0, 1]) {
      for (let i = off; i + 1 < sylPat.length; i += 2) {
        combined.push(sylPat[i].concat(sylPat[i + 1]));
        texts.push(LinesAndSylables[i].concat(LinesAndSylables[i + 1]));
        starts.push(lineStarts[i]);
      }
    }

    // 1) collect every occurrence with absolute syllable positions
    const seen = new Set(); // overlapping windows would otherwise list an occurrence twice
    const occurrences = [];
    for (let i = 0; i < starts.length; i++) {
      const found = findPatterns(combined[i], minMidRhymeLength, maxMidRhymeLength);
      found.indices.forEach(idx => { highlightPattern[starts[i] + idx] = true; });

      found.patterns.forEach(([idxs, pat]) => {
        const absStart = starts[i] + idxs[0];
        const uid = absStart + "|" + pat.join("-");
        if (seen.has(uid)) return;
        seen.add(uid);
        occurrences.push({
          start: absStart,
          end: absStart + pat.length,        // exclusive
          keys: pat,
          text: idxs.map(x => texts[i][x]).join("")
        });
      });
    }

    // 2) drop occurrences that lie completely inside a longer occurrence
    //    (e.g. A-A inside A-A-A), then record the rest
    occurrences.forEach(o => {
      const length = o.end - o.start;
      const insideBigger = occurrences.some(p =>
        (p.end - p.start) > length && p.start <= o.start && p.end >= o.end
      );
      if (!insideBigger) recordPattern("mid", o.keys, o.text);
    });
  }

  // apply highlighting to the input of logResults
  let tInd = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let j = 0; j < line.length; j++) {
      const word = line[j];
      for (let k = 0; k < word.length; k++) {
        word[k].push(highlightPattern[tInd]);
        tInd++;
      }
    }
  }

  // update stats
  stats.set("szótagok", highlightPattern.length);
  stats.set("Rímeló szótagok", highlightPattern.filter(Boolean).length);

  logResults([lines, syllableCounts, wordCounts], stats);
}

/* ------------------------------------------------------------------ */
/*  Rendering                                                          */
/* ------------------------------------------------------------------ */
function logResults(results, stats) {
  const lines = results[0];
  const syllableCounts = results[1];
  const wordCounts = results[2];

  const resultsDiv = document.getElementById('results');
  resultsDiv.innerHTML = ''; // clear previous results

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineDiv = document.createElement('div');

    if (line.length === 0) {
      // empty line: keep the vertical gap, no stats
      lineDiv.appendChild(document.createElement('br'));
      resultsDiv.appendChild(lineDiv);
      continue;
    }

    for (let k = 0; k < line.length; k++) {
      const word = line[k];
      const wordSpan = document.createElement('span');
      wordSpan.textContent = ' ';

      for (let j = 0; j < word.length; j++) {
        const syl = word[j];
        const sylSpan = document.createElement('span');

        if (syl[2] === true) {
          sylSpan.style.color = "black";
          sylSpan.style.backgroundColor = getSyllableColor(syl[1]);
        }
        sylSpan.textContent = syl[0];
        wordSpan.appendChild(sylSpan);
      }
      lineDiv.appendChild(wordSpan);
    }

    const statsSpan = document.createElement('span');
    statsSpan.style.color = '#fff';
    statsSpan.textContent = `    ${wordCounts[i]}sz ${syllableCounts[i]}szt`;
    lineDiv.appendChild(statsSpan);

    resultsDiv.appendChild(lineDiv);
  }

  const sidebarP = document.querySelector(".sidebar p");
  sidebarP.innerHTML = '';
  stats.forEach((value, key) => {
    sidebarP.innerHTML += `<br> ${key}: ${value} </br>`;
  });

  renderPatternStats();

  // hide the text input and show the results
  document.getElementById('text-input').style.display = 'none';
  resultsDiv.style.display = 'block';
}

// Colored rhyme pattern list (rendered into the pattern window), e.g.  A - A - Á ×4
function makePatternRow(entry, label) {
  const row = document.createElement('div');
  row.className = 'pattern-row';

  entry.keys.forEach((k, idx) => {
    if (idx > 0) row.appendChild(document.createTextNode(' - '));
    const s = document.createElement('span');
    s.textContent = k.startsWith('_') ? '?' : k.toUpperCase();
    s.style.backgroundColor = getSyllableColor(k);
    s.style.color = 'black';
    s.style.padding = '0 6px';
    s.style.borderRadius = '3px';
    row.appendChild(s);
  });

  row.appendChild(document.createTextNode(` ×${entry.count}` + (label ? `  (${label})` : '')));
  if (entry.examples.length) row.title = entry.examples.join(', ');
  return row;
}

function renderPatternStats() {
  const box = document.getElementById('pattern-stats');
  if (!box) return;
  box.innerHTML = '';
  const titles = { start: 'Kezdőrímek', end: 'Végrímek', mid: 'Belső rímek' };
  const addHeading = (text) => {
    const h = document.createElement('h4');
    h.textContent = text;
    box.appendChild(h);
  };

  const all = [];
  for (const type of ['start', 'end', 'mid']) {
    rhymeStore[type].forEach(entry => all.push({ entry, label: titles[type] }));
  }
  if (!all.length) {
    const none = document.createElement('div');
    none.textContent = 'Nem található rímminta.';
    box.appendChild(none);
    return;
  }

  // most used across all three finders
  addHeading('Leggyakoribb');
  all.sort((a, b) => b.entry.count - a.entry.count)
     .slice(0, 8)
     .forEach(({ entry, label }) => box.appendChild(makePatternRow(entry, label)));

  // full list per finder
  for (const type of ['start', 'end', 'mid']) {
    if (!rhymeStore[type].size) continue;
    addHeading(titles[type]);
    [...rhymeStore[type].values()]
      .sort((a, b) => b.count - a.count)
      .forEach(entry => box.appendChild(makePatternRow(entry)));
  }
}

/* ------------------------------------------------------------------ */
/*  Syllable helpers                                                   */
/* ------------------------------------------------------------------ */
function addRhymeData(syl) {
  if (syl.includes("a") || syl.includes("A")) return [syl, "a"];
  if (syl.includes("á") || syl.includes("Á")) return [syl, "á"];
  if (syl.includes("e") || syl.includes("E")) return [syl, "e"];
  if (syl.includes("é") || syl.includes("É")) return [syl, "é"];
  if (syl.includes("i") || syl.includes("í") || syl.includes("I") || syl.includes("Í")) return [syl, "i"];
  if (syl.includes("o") || syl.includes("ó") || syl.includes("O") || syl.includes("Ó")) return [syl, "o"];
  if (syl.includes("ö") || syl.includes("ő") || syl.includes("Ö") || syl.includes("Ő")) return [syl, "ö"];
  if (syl.includes("u") || syl.includes("ú") || syl.includes("U") || syl.includes("Ú")) return [syl, "u"];
  if (syl.includes("ü") || syl.includes("ű") || syl.includes("Ü") || syl.includes("Ű")) return [syl, "ü"];
  // no vowel at all: unique key so it never rhymes with anything
  return [syl, "_" + (noVowelCounter++)];
}

function toSyllables(word) {
  const chars = splitIntoChars(word).reverse();
  if (chars.length === 0) return [];

  let result = [];
  let vowelFound = false;
  let consonantAfterVowelFound = false;
  let syl = "";

  chars.forEach((chary) => {
    if (consonants.includes(chary.toLowerCase()) && vowelFound == false) {
      syl = syl + chary.split("").reverse().join("");
    } else if (vowels.includes(chary.toLowerCase()) && vowelFound == false) {
      syl = syl + chary.split("").reverse().join("");
      vowelFound = true;
    } else if (consonants.includes(chary.toLowerCase()) && consonantAfterVowelFound == true) {
      result.push(syl.split("").reverse().join(""));
      syl = chary.split("").reverse().join("");
      vowelFound = false;
      consonantAfterVowelFound = false;
    } else if (consonants.includes(chary.toLowerCase()) && vowelFound == true) {
      syl = syl + chary.split("").reverse().join("");
      consonantAfterVowelFound = true;
    } else if (vowels.includes(chary.toLowerCase()) && vowelFound == true) {
      result.push(syl.split("").reverse().join(""));
      syl = chary.split("").reverse().join("");
      vowelFound = true;
      consonantAfterVowelFound = false;
    }
  });

  result.push(syl.split("").reverse().join(""));
  result = result.reverse();

  // a leading chunk without a vowel gets glued onto the next syllable
  if (!/[aeiouáéíóöőúüűAEIOUÁÉÍÓÖŐÚÜŰ]/.test(result[0]) && result.length > 1) {
    const t = result.shift();
    result[0] = t + result[0];
  }
  return result;
}

function splitIntoChars(str) {
  // Hungarian alphabet including double and triple letters
  const hungarianAlphabet = [
    "a","á","b","c","cs","d","dz","dzs","e","é","f","g","gy","h","i","í","j","k",
    "l","ly","m","n","ny","o","ó","ö","ő","p","q","r","s","sz","t","ty","u","ú",
    "ü","ű","v","w","x","y","z","zs",
    "A","Á","B","C","Cs","D","Dz","Dzs","E","É","F","G","Gy","H","I","Í","J","K",
    "L","Ly","M","N","Ny","O","Ó","Ö","Ő","P","Q","R","S","Sz","T","Ty","U","Ú",
    "Ü","Ű","V","W","X","Y","Z","Zs",
  ];

  const result = [];
  let i = 0;
  while (i < str.length) {
    let char = str[i];

    // triple character (dzs)
    if (i < str.length - 2) {
      const tripleChar = str.substr(i, 3);
      if (tripleChar.toLowerCase() === "dzs") {
        char = tripleChar;
        i += 2;
      }
    }

    // double character (cs, gy, ly, ny, sz, ty, zs, dz)
    if (i < str.length - 1) {
      const doubleChar = str.substr(i, 2);
      if (hungarianAlphabet.includes(doubleChar)) {
        char = doubleChar;
        i++;
      }
    }

    if (hungarianAlphabet.includes(char)) {
      result.push(char);
    }
    i++;
  }
  return result;
}

/* ------------------------------------------------------------------ */
/*  Repeated pattern finder                                            */
/* ------------------------------------------------------------------ */
function findPatterns(array, minPatternLength, maxPatternLength) {
  const patterns = [];
  const usedIndices = new Set();

  function arraySliceEquals(arr, start1, start2, length) {
    for (let i = 0; i < length; i++) {
      if (arr[start1 + i] !== arr[start2 + i]) return false;
    }
    return true;
  }

  for (let length = maxPatternLength; length >= minPatternLength; length--) {
    for (let i = 0; i <= array.length - length; i++) {
      const pattern = array.slice(i, i + length);
      let matchFound = false;

      for (let j = i + length; j <= array.length - length; j++) {
        if (arraySliceEquals(array, i, j, length)) {
          if (!matchFound) {
            patterns.push([[...Array(length).keys()].map(x => x + i), pattern]);
            matchFound = true;
            for (let k = 0; k < length; k++) usedIndices.add(i + k);
          }
          patterns.push([[...Array(length).keys()].map(x => x + j), pattern]);
          for (let k = 0; k < length; k++) usedIndices.add(j + k);
        }
      }
    }
  }

  return {
    indices: Array.from(usedIndices).sort((a, b) => a - b),
    patterns: patterns
  };
}