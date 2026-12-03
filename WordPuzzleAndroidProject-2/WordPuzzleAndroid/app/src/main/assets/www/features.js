
(() => {
  "use strict";

  const STORAGE_KEY = "wordPuzzlePlayerData";

  const defaultData = {
    coins: 0,
    gamesPlayed: 0,
    correctAnswers: 0,
    totalScore: 0,
    lastDailyReward: "",
    achievements: []
  };

  function loadData() {
    try {
      return {
        ...defaultData,
        ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
      };
    } catch {
      return { ...defaultData };
    }
  }

  let data = loadData();
  let previousScore = 0;
  let gameStarted = false;

  function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    updateDisplay();
  }

  function updateDisplay() {
    const coins = document.getElementById("wpCoins");
    const stats = document.getElementById("wpStats");
    const achievements = document.getElementById("wpAchievements");

    if (coins) coins.textContent = data.coins;

    if (stats) {
      stats.innerHTML = `
        <p>🎮 Games played: ${data.gamesPlayed}</p>
        <p>✅ Correct answers: ${data.correctAnswers}</p>
        <p>⭐ Total score: ${data.totalScore}</p>
      `;
    }

    if (achievements) {
      achievements.innerHTML = data.achievements.length
        ? data.achievements.map(a => `<p>🏆 ${a}</p>`).join("")
        : "<p>Play games to unlock achievements!</p>";
    }
  }

  function addAchievement(name) {
    if (!data.achievements.includes(name)) {
      data.achievements.push(name);
      saveData();
    }
  }

  function dailyReward() {
    const today = new Date().toLocaleDateString("en-CA");

    if (data.lastDailyReward === today) {
      alert("You have already collected today's reward!");
      return;
    }

    data.coins += 20;
    data.lastDailyReward = today;
    saveData();

    alert("🎁 Daily reward collected! You received 20 coins.");
  }

  function awardCorrectAnswer() {
    data.coins += 1;
    data.correctAnswers += 1;
    data.totalScore += 10;

    if (data.correctAnswers >= 1) {
      addAchievement("First Correct Answer");
    }

    if (data.correctAnswers >= 50) {
      addAchievement("Word Master");
    }

    if (data.correctAnswers >= 100) {
      addAchievement("Word Champion");
    }

    saveData();
  }

  function gameCompleted() {
    data.coins += 10;
    addAchievement("Game Completed");
    saveData();
    alert("🎉 Congratulations! You earned 10 bonus coins!");
  }

  function createPanel() {
    const panel = document.createElement("section");

    panel.id = "wpFeatures";
    panel.style.cssText = `
      margin-top:18px;
      padding:18px;
      background:#eef2ff;
      border-radius:16px;
      text-align:left;
      color:#172554;
    `;

    panel.innerHTML = `
      <h2>🪙 Player Center</h2>
      <p>Coins: <strong id="wpCoins">0</strong> 🪙</p>
      <button id="wpDailyReward" type="button">
        🎁 Collect Daily Reward (+20)
      </button>

      <hr>
      <h3>📊 Player Statistics</h3>
      <div id="wpStats"></div>

      <hr>
      <h3>🏆 Achievements</h3>
      <div id="wpAchievements"></div>
    `;

    document.querySelector(".game-container").appendChild(panel);

    document.getElementById("wpDailyReward")
      .addEventListener("click", dailyReward);

    updateDisplay();
  }

  function installHooks() {
    if (
      typeof window.startGame !== "function" ||
      typeof window.checkAnswer !== "function" ||
      typeof window.endGame !== "function"
    ) {
      console.error("Word Puzzle game functions were not found.");
      return;
    }

    const originalStart = window.startGame;
    const originalCheck = window.checkAnswer;
    const originalEnd = window.endGame;

    window.startGame = function () {
      const result = originalStart.apply(this, arguments);

      data.gamesPlayed++;
      previousScore = 0;
      gameStarted = true;
      saveData();

      return result;
    };

    window.checkAnswer = function () {
      const scoreElement = document.getElementById("score");
      const before = Number(scoreElement?.textContent || 0);

      const result = originalCheck.apply(this, arguments);

      const after = Number(scoreElement?.textContent || 0);

      if (after > before) {
        awardCorrectAnswer();
      }

      return result;
    };

    window.endGame = function (reason) {
      if (gameStarted) {
        gameStarted = false;

        if (String(reason).includes("completed every word")) {
          gameCompleted();
        }
      }

      return originalEnd.apply(this, arguments);
    };
  }

  function initialize() {
    createPanel();
    installHooks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();

