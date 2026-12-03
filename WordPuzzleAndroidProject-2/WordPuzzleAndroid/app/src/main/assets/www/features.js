

(() => {
  "use strict";

  const KEY = "wordPuzzlePlayerData";

  const defaults = {
    coins: 0,
    gamesPlayed: 0,
    correctAnswers: 0,
    totalScore: 0,
    lastDailyReward: "",
    achievements: []
  };

  let data;

  try {
    data = {
      ...defaults,
      ...JSON.parse(localStorage.getItem(KEY) || "{}")
    };
  } catch {
    data = { ...defaults };
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(data));
    display();
  }

  function achievement(name) {
    if (!data.achievements.includes(name)) {
      data.achievements.push(name);
      save();
    }
  }

  function display() {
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
        ? data.achievements.map(x => `<p>🏆 ${x}</p>`).join("")
        : "<p>Keep playing to unlock achievements!</p>";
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
    save();
    alert("🎁 You received 20 daily reward coins!");
  }

  function correctAnswer() {
    data.coins += 1;
    data.correctAnswers += 1;
    data.totalScore += 10;

    if (data.correctAnswers >= 1)
      achievement("First Correct Answer");

    if (data.correctAnswers >= 50)
      achievement("Word Master");

    if (data.correctAnswers >= 100)
      achievement("Word Champion");

    save();
  }

  function gameCompleted() {
    data.coins += 10;
    achievement("Game Completed");
    save();
    alert("🎉 You completed the game! +10 bonus coins.");
  }

  function initialize() {
    const container = document.querySelector(".game-container");

    if (!container) return;

    const panel = document.createElement("section");
    panel.id = "wpFeatures";

    panel.style.cssText =
      "margin-top:20px;padding:18px;background:#eef2ff;border-radius:16px;text-align:left";

    panel.innerHTML = `
      <h2>🪙 Player Center</h2>
      <p>Coins: <strong id="wpCoins">0</strong> 🪙</p>
      <button id="wpDailyReward" type="button">
        🎁 Daily Reward (+20)
      </button>
      <hr>
      <h3>📊 Statistics</h3>
      <div id="wpStats"></div>
      
<hr>
<h3>🛒 Coin Shop</h3>
<p>Spend your coins on game helpers.</p>

<button id="wpBuyHint" type="button">
  💡 Reveal a letter — 10 coins
</button>

<button id="wpBuyTime" type="button" style="margin-top:10px">
  ⏱️ Extra 15 seconds — 15 coins
</button>

<p id="wpShopMessage"></p>

<hr>
<h3>🏆 Achievements</h3>
<div id="wpAchievements"></div>
`;


    container.appendChild(panel);

    document.getElementById("wpDailyReward")
      .addEventListener("click", dailyReward);
      
document.getElementById("wpBuyHint").addEventListener("click", () => {
  if (data.coins < 10) {
    alert("You need 10 coins!");
    return;
  }

  if (typeof window.wordPuzzleRevealLetter !== "function") {
    alert("Please start a game first.");
    return;
  }

  const letter = window.wordPuzzleRevealLetter();

  if (!letter) {
    alert("Please start a game first.");
    return;
  }

  data.coins -= 10;
  save();

  alert("💡 Your word begins with: " + letter);
});

document.getElementById("wpBuyTime").addEventListener("click", () => {
  if (data.coins < 15) {
    alert("You need 15 coins!");
    return;
  }

  if (!window.wordPuzzleAddTime(15)) {
    alert("Please start a game first.");
    return;
  }

  data.coins -= 15;
  save();

  alert("⏱️ You received 15 extra seconds!");
});

      

    const scoreElement = document.getElementById("score");
    const gameOver = document.getElementById("gameOverScreen");
    const finalMessage = document.getElementById("finalMessage");

    let previousScore = Number(scoreElement.textContent) || 0;
    let previousGameOver = gameOver.hidden;

    document.addEventListener("click", event => {
      const id = event.target.id;

      if (["startBtn", "restartBtn", "playAgainBtn"].includes(id)) {
        previousScore = 0;
        
        queueMicrotask(() => {
          if (!gameOver.hidden) return;
          data.gamesPlayed++;
          save();
        });
      }

      if (id === "checkBtn") {
        queueMicrotask(() => {
          const currentScore = Number(scoreElement.textContent) || 0;

          if (currentScore > previousScore) {
            correctAnswer();
          }

          previousScore = currentScore;
        });
      }
    }, true);

    const observer = new MutationObserver(() => {
      if (previousGameOver && !gameOver.hidden) {
        if (
          finalMessage.textContent.includes("completed every word")
        ) {
          gameCompleted();
        }
      }

      previousGameOver = gameOver.hidden;
    });

    observer.observe(gameOver, {
      attributes: true,
      attributeFilter: ["hidden"]
    });

    display();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
