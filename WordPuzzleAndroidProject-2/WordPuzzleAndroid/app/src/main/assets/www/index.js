// =====================================
// WORD PUZZLE GAME
// =====================================

const wordBank = [
  { word: "APPLE", hint: "A fruit that can be red or green", difficulty: "easy" },
  { word: "BANANA", hint: "A long yellow fruit", difficulty: "easy" },
  { word: "ORANGE", hint: "A citrus fruit", difficulty: "easy" },
  { word: "CHESS", hint: "A strategy board game", difficulty: "easy" },
  { word: "SCHOOL", hint: "A place where students learn", difficulty: "easy" },
  { word: "MONKEY", hint: "An animal that can climb trees", difficulty: "easy" },
  { word: "GUITAR", hint: "A musical instrument", difficulty: "medium" },
  { word: "PYTHON", hint: "A programming language", difficulty: "medium" },
  { word: "ELEPHANT", hint: "A large animal with a trunk", difficulty: "medium" },
  { word: "KEYBOARD", hint: "Used to type on a computer", difficulty: "medium" },
  { word: "COMPUTER", hint: "An electronic device", difficulty: "medium" },
  { word: "JAVASCRIPT", hint: "A language used for web development", difficulty: "hard" },
  { word: "DEVELOPER", hint: "A person who creates software", difficulty: "hard" },
  { word: "ALGORITHM", hint: "A step-by-step method for solving a problem", difficulty: "hard" },
  { word: "DATABASE", hint: "An organized collection of information", difficulty: "hard" },
  { word: "FUNCTION", hint: "Reusable code that performs a task", difficulty: "hard" }
];

const GAME_TIMES = { easy: 90, medium: 60, hard: 45 };
const HIGH_SCORE_KEY = "wordPuzzleHighScore";
const SETTINGS_KEY = "wordPuzzleSettings";

const startScreen = document.getElementById("startScreen");
const gameScreen = document.getElementById("gameScreen");
const gameOverScreen = document.getElementById("gameOverScreen");

const difficultySelect = document.getElementById("difficulty");
const settingsBtn = document.getElementById("settingsBtn");
const settingsModal = document.getElementById("settingsModal");
const settingsDifficulty = document.getElementById("settingsDifficulty");
const settingsSound = document.getElementById("settingsSound");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const startBtn = document.getElementById("startBtn");
const startHighScore = document.getElementById("startHighScore");
const difficultyLabel = document.getElementById("difficultyLabel");

const scrambledWordElement = document.getElementById("scrambled-word");
const hintElement = document.getElementById("hint");
const answerInput = document.getElementById("answer");
const scoreElement = document.getElementById("score");
const timerElement = document.getElementById("timer");
const levelElement = document.getElementById("level");
const messageElement = document.getElementById("message");

const checkBtn = document.getElementById("checkBtn");
const skipBtn = document.getElementById("skipBtn");
const restartBtn = document.getElementById("restartBtn");
const soundBtn = document.getElementById("soundBtn");

const gameOverTitle = document.getElementById("gameOverTitle");
const finalMessage = document.getElementById("finalMessage");
const finalScore = document.getElementById("finalScore");
const newRecord = document.getElementById("newRecord");
const playAgainBtn = document.getElementById("playAgainBtn");
const changeDifficultyBtn = document.getElementById("changeDifficultyBtn");

let currentWord = "";
let score = 0;
let level = 1;
let timeLeft = 60;
let timerInterval = null;
let nextWordTimeout = null;
let remainingWords = [];
let currentDifficulty = "medium";
let gameActive = false;
let answering = false;
let soundEnabled = true;
let audioContext = null;

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (["easy", "medium", "hard"].includes(saved.difficulty)) {
      difficultySelect.value = saved.difficulty;
      settingsDifficulty.value = saved.difficulty;
    }
    if (typeof saved.soundEnabled === "boolean") {
      soundEnabled = saved.soundEnabled;
    }
  } catch (error) {
    // Use the default settings if saved data is unavailable.
  }
  settingsDifficulty.value = difficultySelect.value;
  settingsSound.checked = soundEnabled;
  updateSoundButton();
}

function saveSettings() {
  const selectedDifficulty = settingsDifficulty.value;
  if (["easy", "medium", "hard"].includes(selectedDifficulty)) {
    difficultySelect.value = selectedDifficulty;
  }
  soundEnabled = settingsSound.checked;

  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      difficulty: difficultySelect.value,
      soundEnabled
    }));
  } catch (error) {
    // Settings still work for this session if storage is unavailable.
  }

  updateSoundButton();
  updateHighScoreDisplay();
  closeSettings();
  messageElement.textContent = gameActive
    ? "Settings saved. Difficulty will apply to your next game."
    : "Settings saved!";
  messageElement.className = "notice";
}

function updateSoundButton() {
  soundBtn.textContent = soundEnabled ? "🔊 Sound: On" : "🔇 Sound: Off";
  soundBtn.setAttribute("aria-pressed", String(soundEnabled));
}

function openSettings() {
  settingsDifficulty.value = difficultySelect.value;
  settingsSound.checked = soundEnabled;
  settingsModal.hidden = false;
  settingsBtn.setAttribute("aria-expanded", "true");
}

function closeSettings() {
  settingsModal.hidden = true;
  settingsBtn.setAttribute("aria-expanded", "false");
}

function getHighScore() {
  try {
    return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch (error) {
    return 0;
  }
}

function updateHighScoreDisplay() {
  startHighScore.textContent = `Best score: ${getHighScore()}`;
}

function playSound(frequency, duration = 0.12, type = "sine") {
  if (!soundEnabled) return;

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    audioContext = audioContext || new AudioContextClass();
    if (audioContext.state === "suspended") audioContext.resume();

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);

    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch (error) {
    // The game continues normally if sound is unavailable.
  }
}

function playCorrectSound() {
  playSound(660, 0.12);
  setTimeout(() => playSound(880, 0.16), 110);
}

function playWrongSound() {
  playSound(220, 0.2, "triangle");
}

function scramble(word) {
  if (word.length < 2) return word;

  let letters = word.split("");
  let shuffled = word;

  // Try several shuffles so the displayed word is not the answer.
  for (let attempt = 0; attempt < 15 && shuffled === word; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    shuffled = letters.join("");
  }

  // Guaranteed different arrangement for words with more than one letter.
  if (shuffled === word) {
    shuffled = word.slice(1) + word[0];
  }

  return shuffled;
}

function showScreen(screenToShow) {
  startScreen.hidden = screenToShow !== startScreen;
  gameScreen.hidden = screenToShow !== gameScreen;
  gameOverScreen.hidden = screenToShow !== gameOverScreen;
}

function loadNewWord() {
  if (!gameActive) return;

  if (remainingWords.length === 0) {
    endGame("You completed every word in this difficulty!");
    return;
  }

  const randomIndex = Math.floor(Math.random() * remainingWords.length);
  const selectedWord = remainingWords.splice(randomIndex, 1)[0];

  currentWord = selectedWord.word;
  scrambledWordElement.textContent = scramble(currentWord);
  hintElement.textContent = selectedWord.hint;
  answerInput.value = "";
  messageElement.textContent = "";
  messageElement.className = "";

  answering = false;
  checkBtn.disabled = false;
  skipBtn.disabled = false;
  answerInput.focus();
}

function checkAnswer() {
  if (!gameActive || answering) return;

  const userAnswer = answerInput.value.trim().toUpperCase();

  if (!userAnswer) {
    messageElement.textContent = "Please enter an answer first.";
    messageElement.className = "notice";
    answerInput.focus();
    return;
  }

  if (userAnswer === currentWord) {
    answering = true;
    score += 10;
    level = Math.floor(score / 30) + 1;

    scoreElement.textContent = score;
    levelElement.textContent = level;
    messageElement.textContent = "Correct! Well done! 🎉";
    messageElement.className = "success";

    checkBtn.disabled = true;
    skipBtn.disabled = true;
    playCorrectSound();

    nextWordTimeout = setTimeout(loadNewWord, 850);
  } else {
    messageElement.textContent = "Not quite. Try again!";
    messageElement.className = "error";
    answerInput.select();
    playWrongSound();
  }
}

function skipWord() {
  if (!gameActive || answering) return;

  messageElement.textContent = "Word skipped. Here's another one!";
  messageElement.className = "notice";
  playSound(330, 0.1, "triangle");
  loadNewWord();
}

function startTimer() {
  clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    if (!gameActive) return;

    timeLeft--;
    timerElement.textContent = timeLeft;

    if (timeLeft <= 10 && timeLeft > 0) {
      playSound(440, 0.05, "square");
    }

    if (timeLeft <= 0) {
      endGame("Time is up!");
    }
  }, 1000);
}

function endGame(reason) {
  if (!gameActive) return;

  gameActive = false;
  answering = false;
  clearInterval(timerInterval);
  clearTimeout(nextWordTimeout);

  const previousHighScore = getHighScore();
  const isNewRecord = score > previousHighScore;

  if (isNewRecord) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(score));
    } catch (error) {
      // The game can still finish if local storage is unavailable.
    }
  }

  gameOverTitle.textContent = timeLeft <= 0 ? "⏰ Time's Up!" : "🎉 Game Finished!";
  finalMessage.textContent = reason;
  finalScore.textContent = `Your score: ${score} | Level reached: ${level}`;
  newRecord.textContent = isNewRecord ? "🏆 New high score!" : `Best score: ${Math.max(previousHighScore, score)}`;

  playSound(isNewRecord ? 880 : 300, 0.25);
  updateHighScoreDisplay();
  showScreen(gameOverScreen);
}

function startGame() {
  clearInterval(timerInterval);
  clearTimeout(nextWordTimeout);

  currentDifficulty = difficultySelect.value;
  timeLeft = GAME_TIMES[currentDifficulty];
  score = 0;
  level = 1;
  currentWord = "";
  answering = false;
  gameActive = true;

  remainingWords = wordBank
    .filter(item => item.difficulty === currentDifficulty)
    .map(item => ({ ...item }));

  scoreElement.textContent = score;
  timerElement.textContent = timeLeft;
  levelElement.textContent = level;
  difficultyLabel.textContent = `Difficulty: ${currentDifficulty[0].toUpperCase()}${currentDifficulty.slice(1)}`;

  answerInput.disabled = false;
  checkBtn.disabled = false;
  skipBtn.disabled = false;

  showScreen(gameScreen);
  loadNewWord();
  startTimer();
}

function restartGame() {
  startGame();
}

startBtn.addEventListener("click", startGame);
checkBtn.addEventListener("click", checkAnswer);
skipBtn.addEventListener("click", skipWord);
restartBtn.addEventListener("click", restartGame);
playAgainBtn.addEventListener("click", startGame);

changeDifficultyBtn.addEventListener("click", () => {
  clearInterval(timerInterval);
  clearTimeout(nextWordTimeout);
  gameActive = false;
  updateHighScoreDisplay();
  showScreen(startScreen);
});

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  settingsSound.checked = soundEnabled;
  updateSoundButton();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      difficulty: difficultySelect.value,
      soundEnabled
    }));
  } catch (error) {
    // Sound preference remains active for this session.
  }
});

settingsBtn.addEventListener("click", openSettings);
closeSettingsBtn.addEventListener("click", closeSettings);
saveSettingsBtn.addEventListener("click", saveSettings);
settingsModal.addEventListener("click", event => {
  if (event.target === settingsModal) closeSettings();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !settingsModal.hidden) closeSettings();
});

answerInput.addEventListener("keydown", event => {
  if (event.key === "Enter") checkAnswer();
});

difficultySelect.addEventListener("change", () => {
  settingsDifficulty.value = difficultySelect.value;
  updateHighScoreDisplay();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      difficulty: difficultySelect.value,
      soundEnabled
    }));
  } catch (error) {
    // The selected difficulty still applies to this session.
  }
});

// Load saved preferences, then show the start screen.
loadSettings();
updateHighScoreDisplay();
showScreen(startScreen);
