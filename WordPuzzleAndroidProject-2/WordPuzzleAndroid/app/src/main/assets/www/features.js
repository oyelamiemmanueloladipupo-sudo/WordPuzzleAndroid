
(() => {
  "use strict";

  let data = null;
  let initialized = false;
  let rewardProcessing = false;

  const $ = id => document.getElementById(id);

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[c]);
  }

  function getCloud() {
    return window.wordPuzzleCloud;
  }

  function display() {
    if (!data) return;

    const coins = $("wpCoins");
    const stats = $("wpStats");
    const achievements = $("wpAchievements");

    if (coins) {
      coins.textContent = Number(data.coins) || 0;
    }

    if (stats) {
      stats.innerHTML = `
        <p>🎮 Games played: ${Number(data.gamesPlayed) || 0}</p>
        <p>✅ Correct answers: ${Number(data.correctAnswers) || 0}</p>
        <p>⭐ Total score: ${Number(data.totalScore) || 0}</p>
        <p>🏆 High score: ${Number(data.highScore) || 0}</p>
      `;
    }

    if (achievements) {
      achievements.innerHTML =
        Array.isArray(data.achievements) &&
        data.achievements.length
          ? data.achievements.map(item =>
              `<p>🏆 ${escapeHTML(item)}</p>`
            ).join("")
          : "<p>Keep playing to unlock achievements!</p>";
    }

    window.dispatchEvent(
      new CustomEvent("wordPuzzleFeaturesUpdated", {
        detail: data
      })
    );
  }

  function updateFromCloud() {
    const cloud = getCloud();

    if (!cloud) return;

    const player = cloud.getData();

    if (player) {
      data = player;
      display();
    }
  }

  async function cloudAction(action, successMessage) {
    try {
      const cloud = getCloud();

      if (!cloud) {
        throw new Error("Firebase player system is not ready.");
      }

      const result = await action(cloud);

      if (result === false) {
        return false;
      }

      updateFromCloud();

      if (successMessage) alert(successMessage);

      return true;

    } catch (error) {
      console.error("Player feature error:", error);
      alert(error.message || "Something went wrong.");
      return false;
    }
  }

  // DAILY REWARD
  async function dailyReward() {
    const success = await cloudAction(
      cloud => cloud.claimDailyReward(),
      null
    );

    if (success) {
      alert("🎁 You received 20 daily reward coins!");
    } else {
      updateFromCloud();
      alert("You have already collected today's reward!");
    }
  }

  // REWARDED AD
  function watchRewardedAd() {
    if (!window.AndroidAds ||
        typeof window.AndroidAds.showRewarded !== "function") {
      alert("Rewarded ads are available in the Android app.");
      return;
    }

    window.AndroidAds.showRewarded();
  }

  // Only credit coins after the Android SDK confirms the reward.
  window.addEventListener("wordPuzzleRewardEarned", async () => {
    if (rewardProcessing) return;

    rewardProcessing = true;

    try {
      const success = await cloudAction(
        cloud => cloud.addCoins(20),
        null
      );

      if (success) {
        alert("🎉 You earned 20 coins from the rewarded ad!");
      }
    } finally {
      rewardProcessing = false;
    }
  });

  window.addEventListener("wordPuzzleRewardUnavailable", () => {
    alert("A rewarded ad is not ready yet. Please try again shortly.");
  });

  // COIN SHOP: HINT
  async function buyHint() {
    if (typeof window.wordPuzzleRevealLetter !== "function") {
      alert("Please start a game first.");
      return;
    }

    const letter = window.wordPuzzleRevealLetter();

    if (!letter) {
      alert("Please start a game first.");
      return;
    }

    const success = await cloudAction(
      cloud => cloud.spendCoins(10),
      null
    );

    if (!success) {
      alert("You need 10 coins!");
      return;
    }

    alert("💡 Your word begins with: " + letter);
  }

  // COIN SHOP: EXTRA TIME
  async function buyTime() {
    if (typeof window.wordPuzzleAddTime !== "function") {
      alert("Please start a game first.");
      return;
    }

    const success = await cloudAction(
      cloud => cloud.spendCoins(15),
      null
    );

    if (!success) {
      alert("You need 15 coins!");
      return;
    }

    if (!window.wordPuzzleAddTime(15)) {
      await cloudAction(
        cloud => cloud.addCoins(15),
        null
      );

      alert("Please start a game first. Your coins were refunded.");
      return;
    }

    alert("⏱️ You received 15 extra seconds!");
  }

  // INITIALIZE PLAYER CENTER
  function initialize() {
    if (initialized) return;

    const container = document.querySelector(".game-container");

    if (!container) {
      console.error("Game container not found.");
      return;
    }

    initialized = true;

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

      <button id="wpRewardedAd" type="button"
        style="margin-top:10px">
        📺 Watch an Ad to Earn 20 Coins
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

      <button id="wpBuyTime" type="button"
        style="margin-top:10px">
        ⏱️ Extra 15 seconds — 15 coins
      </button>

      <hr>

      <h3>🏆 Achievements</h3>
      <div id="wpAchievements"></div>
    `;

    container.appendChild(panel);

    $("wpDailyReward").addEventListener("click", dailyReward);
    $("wpRewardedAd").addEventListener("click", watchRewardedAd);
    $("wpBuyHint").addEventListener("click", buyHint);
    $("wpBuyTime").addEventListener("click", buyTime);

    // Detect new game starts
    const scoreElement = $("score");
    const gameOver = $("gameOverScreen");
    const finalMessage = $("finalMessage");

    let previousScore = Number(scoreElement?.textContent) || 0;
    let previousGameOver = gameOver ? gameOver.hidden : true;

    document.addEventListener("click", event => {
      const button = event.target.closest("button");
      const id = button?.id;

      if (["startBtn", "restartBtn", "playAgainBtn"].includes(id)) {
        previousScore = 0;

        queueMicrotask(() => {
          if (gameOver && !gameOver.hidden) return;

          cloudAction(
            cloud => cloud.recordGameStarted(),
            null
          );
        });
      }

      if (id === "checkBtn") {
        queueMicrotask(() => {
          const currentScore =
            Number(scoreElement?.textContent) || 0;

          if (currentScore > previousScore) {
            cloudAction(
              cloud => cloud.recordCorrectAnswer(),
              null
            );

            cloudAction(
              cloud => cloud.updateHighScore(currentScore),
              null
            );
          }

          previousScore = currentScore;
        });
      }

    }, true);

    // Detect completed games
    if (gameOver) {
      const observer = new MutationObserver(() => {
        if (previousGameOver && !gameOver.hidden) {
          if (
            finalMessage?.textContent.includes(
              "completed every word"
            )
          ) {
            cloudAction(
              cloud => cloud.completeGame(),
              "🎉 You completed the game! +10 bonus coins."
            );

            // Show an interstitial after game completion.
            if (window.AndroidAds &&
                typeof window.AndroidAds.showInterstitial === "function") {
              window.AndroidAds.showInterstitial();
            }
          }
        }

        previousGameOver = gameOver.hidden;
      });

      observer.observe(gameOver, {
        attributes: true,
        attributeFilter: ["hidden"]
      });
    }

    updateFromCloud();

    console.log("Word Puzzle Player Center initialized!");
  }

  // FIRESTORE LIVE UPDATES
  window.addEventListener("wordPuzzleFirebaseReady", initialize);

  window.addEventListener("wordPuzzlePlayerUpdated", event => {
    data = event.detail;
    display();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }

})();
