import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  increment,
  arrayUnion,
  collection,
query,
orderBy,
limit,
getDocs,
where
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyA-Pa4SGmZ19XGj_eHSGpCJd0YCY5xXEFA",
  authDomain: "word-puzzle-1a1a8.firebaseapp.com",
  projectId: "word-puzzle-1a1a8",
  storageBucket: "word-puzzle-1a1a8.firebasestorage.app",
  messagingSenderId: "161791445480",
  appId: "1:161791445480:web:95d4286e053addee8f3c5d",
  measurementId: "G-DM49KXDV7P"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

// Initialize Firestore
const db = getFirestore(app);

console.log("Firebase connected successfully!");
// =================================
// AUTOMATIC PLAYER ACCOUNT SYSTEM
// =================================

let currentPlayer = null;
let currentPlayerData = null;

// =====================================
// SHARED FIREBASE PLAYER API
// =====================================

let playerSyncStarted = false;

async function updateCloudPlayer(updateFunction) {
    const user = auth.currentUser;

    if (!user) {
        throw new Error("Player is not authenticated.");
    }

    const playerRef = doc(db, "players", user.uid);

    return await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(playerRef);

        if (!snapshot.exists()) {
            throw new Error("Player profile does not exist.");
        }

        const playerData = snapshot.data();
        const updates = updateFunction(playerData);

        if (updates === null) return false;

        transaction.update(playerRef, updates);

        return true;
    });
}

window.wordPuzzleCloud = {

    getData() {
        return currentPlayerData
            ? { ...currentPlayerData }
            : null;
    },

    
    async recordCorrectAnswer(currentScore) {
        return updateCloudPlayer(player => {
            const answers =
                (Number(player.correctAnswers) || 0) + 1;

            const monthKey = new Date()
                .toISOString()
                .slice(0, 7);

            const previousMonthlyScore =
                player.scoreMonth === monthKey
                    ? Number(player.monthlyScore) || 0
                    : 0;

            const achievements = [];

            if (answers === 1) {
                achievements.push("First Correct Answer");
            }

            if (answers === 50) {
                achievements.push("Word Master");
            }

            if (answers === 100) {
                achievements.push("Word Champion");
            }

            const updates = {
                coins: (Number(player.coins) || 0) + 1,
                correctAnswers: answers,
                totalScore: (Number(player.totalScore) || 0) + 10,
                monthlyScore: previousMonthlyScore + 10,
                scoreMonth: monthKey
            };

            if (
                Number.isSafeInteger(currentScore) &&
                currentScore >= 0
            ) {
                updates.highScore = Math.max(
                    Number(player.highScore) || 0,
                    currentScore
                );
            }

            if (achievements.length) {
                updates.achievements = arrayUnion(...achievements);
            }

            return updates;
        });
    },

async recordCorrectAnswer() {
    return updateCloudPlayer(player => {

        const answers =
            (Number(player.correctAnswers) || 0) + 1;

        const monthKey = new Date()
            .toISOString()
            .slice(0, 7);

        const previousMonthlyScore =
            player.scoreMonth === monthKey
                ? Number(player.monthlyScore) || 0
                : 0;

        const achievements = [];

        if (answers === 1)
            achievements.push("First Correct Answer");

        if (answers === 50)
            achievements.push("Word Master");

        if (answers === 100)
            achievements.push("Word Champion");

        const updates = {
            coins: (Number(player.coins) || 0) + 1,
            correctAnswers: answers,
            totalScore: (Number(player.totalScore) || 0) + 10,

            // Monthly leaderboard scores
            monthlyScore: previousMonthlyScore + 10,
            scoreMonth: monthKey
        };

        if (achievements.length) {
            updates.achievements = arrayUnion(...achievements);
        }

        return updates;
    });
},

    

    async recordGameStarted() {
        return updateCloudPlayer(player => ({
            gamesPlayed: (Number(player.gamesPlayed) || 0) + 1
        }));
    },

    async completeGame() {
        return updateCloudPlayer(() => ({
            coins: increment(10),
            achievements: arrayUnion("Game Completed")
        }));
    },

    async claimDailyReward() {
        const today = new Date().toLocaleDateString("en-CA");

        return updateCloudPlayer(player => {
            if (player.lastDailyReward === today) {
                return null;
            }

            return {
                coins: (Number(player.coins) || 0) + 20,
                lastDailyReward: today
            };
        });
    },

    async updateHighScore(score) {
        if (!Number.isSafeInteger(score) || score < 0) {
            throw new Error("Invalid score.");
        }

        return updateCloudPlayer(player => ({
            highScore: Math.max(
                Number(player.highScore) || 0,
                score
            )
        }));
    }
};

// Keep player information synchronized with Firestore
function startPlayerRealtimeSync() {
    if (!currentPlayer || playerSyncStarted) return;

    playerSyncStarted = true;

    const playerRef = doc(db, "players", currentPlayer.uid);

    onSnapshot(playerRef, snapshot => {
        if (!snapshot.exists()) return;

        currentPlayerData = snapshot.data();

        window.dispatchEvent(
            new CustomEvent("wordPuzzlePlayerUpdated", {
                detail: currentPlayerData
            })
        );
    }, error => {
        console.error("Player synchronization error:", error);
    });

    window.dispatchEvent(
        new Event("wordPuzzleFirebaseReady")
    );
}


async function createPlayerProfile(user) {
    const playerRef = doc(db, "players", user.uid);

    const playerSnapshot = await getDoc(playerRef);

    if (!playerSnapshot.exists()) {

        const newPlayer = {
            displayName: "Player" + Math.floor(1000 + Math.random() * 9000),
            coins: 100,
            highScore: 0,
            gamesPlayed: 0,
            correctAnswers: 0,
            totalScore: 0,
            achievements: [],
            createdAt: serverTimestamp(),
            lastDailyReward: ""
        };

        await setDoc(playerRef, newPlayer);

        currentPlayerData = newPlayer;

        console.log("New player profile created!");

    } else {

        currentPlayerData = playerSnapshot.data();

        console.log("Returning player profile loaded!");
    }

    currentPlayer = user;

startPlayerRealtimeSync();

console.log("Player UID:", user.uid);
    console.log("Player Data:", currentPlayerData);
}

// Listen for authentication changes
onAuthStateChanged(auth, async (user) => {

    if (user) {

        try {
            await createPlayerProfile(user);
          showWelcomeScreen();
        } catch (error) {
            console.error("Player profile error:", error);
        }

    } else {

        signInAnonymously(auth).catch((error) => {
            console.error("Authentication error:", error);
        });

    }

});
const wordBank = [
  {
    "word": "APPLE",
    "hint": "A fruit that can be red or green",
    "difficulty": "easy"
  },
  {
    "word": "BANANA",
    "hint": "A long yellow fruit",
    "difficulty": "easy"
  },
  {
    "word": "ORANGE",
    "hint": "A citrus fruit",
    "difficulty": "easy"
  },
  {
    "word": "CHESS",
    "hint": "A strategy board game",
    "difficulty": "easy"
  },
  {
    "word": "SCHOOL",
    "hint": "A place where students learn",
    "difficulty": "easy"
  },
  {
    "word": "MONKEY",
    "hint": "An animal that can climb trees",
    "difficulty": "easy"
  },
  {
    "word": "GUITAR",
    "hint": "A musical instrument",
    "difficulty": "medium"
  },
  {
    "word": "PYTHON",
    "hint": "A programming language",
    "difficulty": "medium"
  },
  {
    "word": "ELEPHANT",
    "hint": "A large animal with a trunk",
    "difficulty": "medium"
  },
  {
    "word": "KEYBOARD",
    "hint": "Used to type on a computer",
    "difficulty": "medium"
  },
  {
    "word": "COMPUTER",
    "hint": "An electronic device",
    "difficulty": "medium"
  },
  {
    "word": "JAVASCRIPT",
    "hint": "A language used for web development",
    "difficulty": "hard"
  },
  {
    "word": "DEVELOPER",
    "hint": "A person who creates software",
    "difficulty": "hard"
  },
  {
    "word": "ALGORITHM",
    "hint": "A step-by-step method for solving a problem",
    "difficulty": "hard"
  },
  {
    "word": "DATABASE",
    "hint": "An organized collection of information",
    "difficulty": "hard"
  },
  {
    "word": "FUNCTION",
    "hint": "Reusable code that performs a task",
    "difficulty": "hard"
  },
  {
    "word": "THE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AND",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THAT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WAS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HIS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WITH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NOT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FROM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BUT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YOU",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HER",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HIM",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHICH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WERE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALL",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THIS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ARE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ONE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHO",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHAT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THERE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEIR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "INTO",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MORE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OUT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PIERRE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOULD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRINCE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DID",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ONLY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COULD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NOW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MAN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ITS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WILL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TIME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AFTER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OTHER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ABOUT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SUCH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEFORE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "VERY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HOW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHOULD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OVER",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YOUR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THESE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NATASHA",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THAN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THOSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WELL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OLD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIRST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANDREW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HIMSELF",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MEN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TWO",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOWN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FACE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UPON",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CAN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LIKE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FRENCH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OUR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KNOW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WITHOUT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WENT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MADE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LITTLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LONG",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STATES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CAME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHERE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNDER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ROOM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MUST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EYES",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STILL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRINCESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THOUGHT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PEOPLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WAR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LIFE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AGAIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANOTHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AWAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GENERAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LEFT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THROUGH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEGAN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GREAT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OWN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALSO",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ASKED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ROSTOV",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHILE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "JUST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ARMY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOOKED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AMERICAN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COUNT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BACK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GOOD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHOLE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHALL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HEAD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOSCOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MARY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PART",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GOVERNMENT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FELT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEEMED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HERE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YES",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOMETHING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PLACE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAVING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MUCH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STATE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HOUSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AGAINST",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BETWEEN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVERY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THOUGH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NOTHING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EMPEROR",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HEARD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NICHOLAS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OFF",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BECAUSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YOUNG",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BONE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TAKE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DISEASE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MANY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALWAYS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NAPOLEON",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEVER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THREE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DON",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SKIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TISSUE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOOK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YEARS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ONCE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOOK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNITED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THINK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ROUND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOUND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOO",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BLOOD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "POWER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FATHER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KUTUZOV",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BOTH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "USUALLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SMALL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GIVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SIDE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MAKE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DURING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "QUITE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TURNED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOOR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COUNTESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KNEW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SUDDENLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TELL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOLD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHOM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOOKING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOMENT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALREADY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LARGE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HOLMES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "END",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHAPTER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TREATMENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OFFICER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "VOICE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RUSSIAN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WORDS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HANDS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DAYS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CASES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AMONG",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVERYTHING",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CALLED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SONYA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CONGRESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OFTEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GAVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BATTLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HISTORY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CASE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TAKEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PUT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DENISOV",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "POSITION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HOWEVER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DONE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SMILE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOMETIMES",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COUNTRY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FREE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOON",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNDERSTAND",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EACH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KNOWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOLDIERS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OTHERS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BECOME",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FAR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BROUGHT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALONG",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ORDER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ESPECIALLY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEHIND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOMEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COURSE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RESULT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STOOD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PATIENT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WORK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "JOINT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANYTHING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CAUSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GOING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVIDENTLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEVERAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRESIDENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LESS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WIFE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PASSED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "INFECTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MATTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GIVEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GOD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WORLD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEELING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CERTAIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHIEF",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FRONT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOES",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ACTION",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHETHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHITE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "QUESTION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOVEMENT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CONDITION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SON",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MIND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HERSELF",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "POSSIBLE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BODY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALONE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MORNING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HORSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LATER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOWARD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DEATH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRESENT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOLOKHOV",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOLLOWED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LABOR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NECESSARY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MONEY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OPEN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNTIL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOMAN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALMOST",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NERVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WANT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RAN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ACT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THINGS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EXPRESSION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIG",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "USE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REPLIED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SENT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TROOPS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HALF",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOUTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BUSINESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OFFICERS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BECAME",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WITHIN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOTHER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ENGLAND",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COMMANDER",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOUND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TAKING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEMSELVES",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PAIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NUMBER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LEAVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AMERICA",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WORD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ABOVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ADDED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PARTY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PARTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TABLE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HOME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANNA",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BORIS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EITHER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TISSUES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ENEMY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FACT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CONTINUED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HIGH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LETTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOUR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RED",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PUBLIC",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PROJECT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HELD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TALK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COMMON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WEST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EXAMPLE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NATIONAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "IMPORTANT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CRIED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FRIEND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CARRIED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ENTERED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GOT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NOR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SECOND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RECEIVED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SURFACE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEXT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CANNOT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "USED",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GLANDS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVER",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIRE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DIFFERENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNION",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ITSELF",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REALLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TWENTY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AROUND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EARLY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SAYING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SITTING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PETYA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FULL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BETTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BRITISH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVENING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GUTENBERG",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ARM",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NAME",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BONES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HORSES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ROAD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SINCE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOGETHER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "POLITICAL",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THOUSAND",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COLD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HEART",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORMS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SPEAK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHOUTED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MEANS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ASK",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KEPT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "IMPOSSIBLE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DUE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ARMS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "VESSELS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LINE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MOVED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PETERSBURG",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BECOMES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ROSE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WISH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "VASILI",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CONDITIONS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SYSTEM",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TUBERCULOUS",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GONE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RISE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DRAWING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORCE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THIRD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KING",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHORT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TIMES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVERYONE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BLACK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORMED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRESSURE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAIR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAWS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CLEAR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FELLOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LONGER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHILDREN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REMAINED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HELP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "READY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REGIMENT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORWARD",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HUNDRED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RESULTS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AIR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MILITARY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RODE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NORTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PEACE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MYSELF",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOUNDED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANSWERED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CROWD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TRIED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BEYOND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GROWTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEWS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PAST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "POINT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANYONE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ORDERS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TUMOUR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SERVICE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ACROSS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANATOLE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "INTEREST",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "UNDERSTOOD",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BED",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REACHED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STRANGE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TEN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "READ",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CLOSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOUND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RATHER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PROCESS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SELF",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAPPY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SPOKE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BESIDE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OPINION",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STANDING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FREQUENTLY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LIMB",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TRADE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COMING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MAKING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OPENED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PRESENCE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TILL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DEEP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOLDIER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORMATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AFFAIRS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANEURYSM",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OPERATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SHOW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WANTED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THUS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FIELD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RAISED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ENGLISH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SLAVERY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FAMILY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STOPPED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REPEATED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WISHED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PERHAPS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TURNING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HAPPENED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOLLOWING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEEING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COLONIES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "APPLIED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TRUE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ANSWER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MUSCLES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NECK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "OCCUR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EVENTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PERIOD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TALKING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AFFECTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KIND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REVOLUTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WON",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ABLE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ELSE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOOT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CUT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RAPIDLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "APPEARED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LED",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOWER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GERMAN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HUSBAND",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOUTHERN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ASSOCIATED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "YORK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ABSCESS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TERRIBLE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LEAST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LYMPH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RETURNED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RUSSIA",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SPREAD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LOCAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MIDDLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COMPANY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REASON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NOTICED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEATURES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ATTENTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RETURN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CAMPAIGN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MERELY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TUMOURS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TURN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STEPS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WHOSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SILENT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WATER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "EFFECT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LAID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GIVING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WINDOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WOUNDS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THEREFORE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOFT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PERSON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEDERAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SUBJECT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SPEAKING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SIZE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DINNER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HONOR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOCTOR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BELIEVE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "WAITING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DAUGHTER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STRENGTH",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PLACED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "QUICKLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COLONIAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "IMMEDIATELY",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DARK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TRYING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "QUESTIONS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CITY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HARD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STREET",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEET",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "VIEW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MEASURES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "DOING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "USUAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REMOVED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BOLKONSKI",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SIR",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FELL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "LADY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CIVIL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PAPER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORMER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ACCOUNT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BROTHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FOREIGN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SIX",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHILD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FORCES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEARLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GLANCED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REPUBLICAN",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FINE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ENOUGH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TOWN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CLOSED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHARACTER",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COURT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "AFRAID",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HARDLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEVERE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SINGLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COAT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SIDES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TEARS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "PLEASE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FREEDOM",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "KNEE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "JOINTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SYMPTOMS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "MEET",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SEAT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "HUMAN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CANCER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FRANCE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GROUND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NATURE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SYPHILIS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "BOY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ACUTE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NATION",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "COVERED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOCIETY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GANGRENE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "REMARKED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SOUL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ARTERY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "RIGHTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "STRONG",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "CHANGES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "NEITHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "ALTHOUGH",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SPIRIT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "SWELLING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "FEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GIRL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "GREW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "THIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "easy"
  },
  {
    "word": "TONE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOURS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REPLY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ADJUTANT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WASHINGTON",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LATE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PALE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BRING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HELENE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DEAD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MOUTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXCEPT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACCORDING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONSIDERED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AREA",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FACES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "YOURSELF",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FEEL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SMILING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REMEMBER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NEED",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FRESH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ROSTOVS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOMEONE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VILLAGE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CLINICAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLAN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LESIONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SPECIAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ULCER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SMILED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONTRARY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOUR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ATTACK",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEMBERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BRIDGE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FINALLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FRIENDS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EMPLOYED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LISTENED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BAGRATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BAD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PUS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VARIOUS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ALEXANDER",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PASS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEMBRANE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DREW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TAKES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EUROPE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OCCURS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GROWING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HAEMORRHAGE",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DOUBT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MUSCLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRIMARY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PAVLOVNA",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMMAND",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DESCRIBED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONVENTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SYPHILITIC",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GLAD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "APPEAR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHANGE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GEORGE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOPE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JOHN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WROTE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAUSES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NERVES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POWERS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOWED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VOICES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DECIDED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RELATIONS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TERMS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ORDERED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RUSSIANS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VIRGINIA",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIFFICULT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SECONDARY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUPPURATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRAWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIXED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROBABLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIPS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SAYS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KILLED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIABLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UNABLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FINGERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MINUTES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OPENING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIRECTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REPUBLICANS",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEG",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RUN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STRUCK",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NATURAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMPLETE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GOVERNOR",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FRIGHTENED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SMOKE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STAFF",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STUDY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SISTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAPITAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOLDING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CRY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BLUE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LOSS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MOVING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COLONEL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GREATER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARRIAGE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BEGINNING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HAPPINESS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KEEP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIRM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "IDEA",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIRECT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MASTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "METHOD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REMAIN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SERIOUS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DECLARED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RUNNING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STEP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GROUP",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HEAVY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INDEED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIMPLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SARCOMA",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONSISTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLEASURE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RELATION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INCREASED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ILL",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAMP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRESS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARKED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FURTHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PREPARED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INFLUENCE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AGE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEAD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VESSEL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INSTEAD",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ALPATYCH",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROPERTY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THINKING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DUTY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEADERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MATTERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SILENCE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DISEASES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INDUSTRY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHAIR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARCH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UNCLE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIVING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MANNER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPRESSED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "APPEARANCE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEEMS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VEINS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHANGED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHIEFLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PASSING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PREVENT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TERM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LINES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STORY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SLOWLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BESIDES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POPULAR",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LORD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ANGRY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEVEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEAVING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ATTENDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRODUCED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LOW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OFFICE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VICTORY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACTIVITY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OBSERVED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MIKHAYLOVNA",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EAST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CELLS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UPPER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EFFORT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INJURY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MONTHS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CLEARLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BOURIENNE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POOR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LATTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TENDON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIMILAR",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRESSING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HISTORIANS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ESTABLISHED",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PAY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LOVED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CORNER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SERIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SILVER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXCELLENCY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WAIT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BROKEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAPTAIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIVIDED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PEASANTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DESTROYED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EVERYBODY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FUTURE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPECTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BOOK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GOLD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THOUGHTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JEFFERSON",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ORGANISMS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOULDERS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DANGER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TARIFF",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STRAIGHT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ROSTOPCHIN",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SURE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KISSED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THIRTY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPLAIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UNIFORM",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RESULTING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EASY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FINGER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONTROL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PORTION",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRESSED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRISONERS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RULE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ASKING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHRONIC",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PURPOSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MAJORITY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OCCURRED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CLOCK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FILLED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HEALTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ARRIVED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRODUCE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ECONOMIC",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REMEMBERED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ULCERS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PERSONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMMERCE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ELECTION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CERTAINLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRESENTED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INDIVIDUAL",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEGS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LYING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "QUIET",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEETING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DISTANCE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ARTICULAR",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXCLAIMED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INTERESTS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EARTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MAMMA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SPITE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WEEKS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHURCH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FOLLOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOUSES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REGION",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SECTION",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WESTERN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WRITTEN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GENERALS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HANDSOME",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "IMPORTANCE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEEM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VEIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GLASS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AFFAIR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POLICY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OCCUPIED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POLITICS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOULDER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NOTE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BELOW",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OUGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TRUTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEADING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEANING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BACTERIA",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INCREASE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LAUGHING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUFFRAGE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MOVEMENTS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HOLD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DROVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BRIGHT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EASILY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PAPERS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RUSHED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEIZED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SENATE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SLIGHT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "READING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WHATEVER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIAGNOSIS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TERRITORY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AID",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIVED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARYA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEANT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SLEEP",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TREATY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIVISION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DEVELOPMENT",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GUNS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MISS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RIVER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FARMERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ADVANCED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PYOGENIC",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TOMORROW",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUFFERING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EVENT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ROYAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SPENT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VARIETIES",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DESTRUCTION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EYE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NONE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SAVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VOTE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MILES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EVIDENT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OUTSIDE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PASSAGE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SETTLED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BALASHEV",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RAILWAYS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REGARDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIFFICULTY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BANK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MAIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NORMAL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CITIZENS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOUTING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOLUTION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AGO",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AIM",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EQUAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLAIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STAGE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "APPEARS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LETTERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REMOVAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BORODINO",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INJURIES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPERIENCE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TEA",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HILL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ENTER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARRIED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INVOLVED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SURPRISE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INTERRUPTED",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PAID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FLOOR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FORTY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VALUE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WILSON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HEALING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HUSSARS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INFECTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HAT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WIDE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ASIDE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THANK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TALKED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DMITRIEVNA",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOWING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUPPORT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIRECTLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARTILAGE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SURROUNDED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ENDS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NOSE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARRY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SENSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WRONG",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIGURE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LADIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OBJECT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EFFORTS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FARTHER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIBROUS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NATIONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROGRESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONNECTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TEMPERATURE",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REAL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KNOWS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAUSED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LESION",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRESSED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MAJESTY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ORDINARY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SMOLENSK",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FRENCHMAN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPERIENCED",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MASS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MOVE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ISSUE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LARGER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INSTANT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LAUGHED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHERLOCK",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PATH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FLANK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FLUID",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GROWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LISTEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WALKED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LEARNED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXTERNAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GALLOPED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AUTHORITY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DISCHARGE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GENTLEMEN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONNECTIVE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POPULATION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SURROUNDING",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BILL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIGN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STOP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BEGUN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WORKS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXTENT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HAPPEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PARTIES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EUROPEAN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GENTLEMAN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BENT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BERG",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FATE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEAN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AVOID",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RANKS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIGNS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NOTICE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ABSENCE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONSIDER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GLANCING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SYNOVIAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BEAUTIFUL",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INDUSTRIAL",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAP",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SAKE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BEGIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOURCE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KNOWING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAROLINA",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DEMOCRACY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WHISPERED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BREAK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CROSS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIGHT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RAPID",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THREW",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACTIVE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAVITY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CHANCE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DESIRE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ESCAPE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MUCOUS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "IMAGINE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "READILY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STARTED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FINISHED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARRIAGE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NORTHERN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLEASANT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REACTION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OPPOSITION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TENDERNESS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WEEK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BOUND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BROKE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MARRY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COLOUR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HIGHER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ADVANCE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CLOSELY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLEASED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RECEIVE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TREATED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MULTIPLE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRACTICE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMPLETELY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUPERFICIAL",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIFTY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GAZED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CANNON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DEGREE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POLICE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOUNDS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UNLESS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RETREAT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BONAPARTE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOIL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HILLS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TODAY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GUARDS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CENTURY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DESPITE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HEARING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MEASURE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRIVATE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUCCESS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ADJACENT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ORIGINAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DEMOCRATS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THOUSANDS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CIRCULATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OHIO",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RICH",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BROAD",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ELBOW",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AMOUNT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BODIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SLAVES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SPOKEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "THROWN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GETTING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JACKSON",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "METHODS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INTERNAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROPOSED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REQUIRED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DANGEROUS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ESSENTIAL",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PARTICULAR",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "III",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SAD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CALM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SORT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ALLOW",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BOOTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GLANCE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIMPLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COMPOSED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OFFICIAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PERSONAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "APPOINTED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GENERALLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ROOSEVELT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONTINUALLY",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LOOSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PORCH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CAUGHT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FIRING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POINTED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ENTIRELY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FAT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JOY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SIT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACTS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GRAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HUGE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SCAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "STAND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLACES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOUGHT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BELIEVED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIRECTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AMENDMENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GRADUALLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LISTENING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POSSIBILITY",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WOOD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "GIVES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LOOKS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ESTATE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TENDER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POINTING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROVIDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SERVANTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INDICATED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MALIGNANT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TRY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MAID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RAYS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TYPE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EBOOK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHOCK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ASLEEP",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REGARD",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REPORT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CONTACT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ENGAGED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXPRESS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "OFFERED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "UNKNOWN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WEARING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACCEPTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARRYING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SITUATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AFFECTIONS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIE",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PER",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BEAR",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LIES",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SNOW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DRIVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LODGE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ROOMS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WRITE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BREAST",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "KINDLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RARELY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ALLOWED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EXCITED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RUPTURE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ARTICLES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NONSENSE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NECESSITY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FOUNDATION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WEAK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "APART",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PLANS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "REACH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PRETTY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JUSTICE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TENDENCY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BRILLIANT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INCLUDING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ACCOMPANIED",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TAX",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AMID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SOFA",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "JAMES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TWICE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DUTIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FORGET",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HUSSAR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "NEARER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RISING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUPPLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PAINFUL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COSSACKS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "INFANTRY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MILLIONS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PECULIAR",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SLIGHTLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "DIED",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "HEAT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RARE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "CARTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SHARP",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "MINUTE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "POINTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "WATSON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BURNING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "COSSACK",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "LINCOLN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "VARIETY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "AGITATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "RECOGNIZED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BIG",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SEA",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SUN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "BALD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "FORTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "PROVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "SPEECH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TIKHON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "ANGRILY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "EFFECTS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "medium"
  },
  {
    "word": "TOWARDS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BECOMING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONVINCED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SOVEREIGN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRINCIPLES",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GRANULATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VOL",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SORE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADAMS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CHEST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FAVOR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GOODS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GRAND",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRESS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "QUICK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VISIT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PUSHED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SECRET",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SOCIAL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADOPTED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HIGHEST",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMPANION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "APPROACHED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONCEPTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEMOCRATIC",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INTRODUCED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DYING",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PARIS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SERFS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COTTON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HANDED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROVED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXPOSED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIMITED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BLEEDING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OPPOSITE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROMISED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONCERNED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SURPRISED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INHABITANTS",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MERE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "YARD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUITE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NEEDED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PAUSED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUDDEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "THEORY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CAVALRY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PACIFIC",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "QUIETLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EVIDENCE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FAMILIAR",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LAUGHTER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AMERICANS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPERANSKI",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LEGISLATURE",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IRON",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MAJOR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SLAVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TOWNS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CIRCLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOURTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIKELY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MARROW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ORIGIN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REPAIR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VALLEY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BATTERY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FLUSHED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIBERTY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PEASANT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TOUCHED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARRESTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEFINITE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FEELINGS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HAMILTON",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROBLEMS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BENNIGSEN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OURSELVES",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OPERATIONS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "THROUGHOUT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MISSISSIPPI",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CENT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ONES",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AGREE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BUILT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SORRY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "THICK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BURNED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CITIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEEPLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEMAND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIELDS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WEALTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACTIONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BENEATH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BRITAIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EQUALLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IMMENSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RAISING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RESPECT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARTERIES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FORMERLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPLENDID",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REMARKABLE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "APPLICATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANTI",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPOT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LANDS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TEETH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FORCED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOREST",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "JOINED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LONDON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SELDOM",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STREAM",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADDRESS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ATTEMPT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CENTRAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COUNCIL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOUNDED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROBLEM",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REGULAR",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STRUGGLE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROMINENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PERIOSTEUM",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BOX",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOOD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PITY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RISK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VERA",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WALK",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WARM",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BURSA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FEVER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIKED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ISLAND",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MAINLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TUSHIN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "YELLOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CROSSED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TELLING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARRANGED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONFLICT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXTENDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OBTAINED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PARALYSIS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SEPARATED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUFFICIENT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BARE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DULL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GROW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHED",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TALL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPAIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GENIUS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SECURE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUPREME",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VISITOR",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DOMESTIC",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MATERIAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MINISTER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MUSCULAR",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MUTTERED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SURFACES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HURRIEDLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADDRESSING",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SAC",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHIP",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WORN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BURST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLASS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TRUNK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CHOSEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIRMLY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "USEFUL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PUTTING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RAILWAY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REMAINS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STREETS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONSTANT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENORMOUS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MOREOVER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "POWERFUL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AFFECTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMPANIES",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SENSATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AMPUTATION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INDEPENDENT",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INFORMATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BLOW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLAY",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CANAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEVIL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FACTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STONE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TOUCH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WALLS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EMPIRE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FALLEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GUESTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIFTED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OEDEMA",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXTREME",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MILLION",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REFUSED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TENDONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADDITION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ATTITUDE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GREATEST",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INNOCENT",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "QUARTERS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SILENTLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ABANDONED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADDRESSED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CAREFULLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AFTERWARDS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENTERPRISE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROPORTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SETTLEMENT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXAMINATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLUB",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CURE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ONTO",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ALIVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BLAME",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BOWED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BROWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GIRLS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "JULIE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHAFT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SKULL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AGREED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ASSUME",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RIDING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RUBLES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CURRENT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WALKING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AUSTRIAN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BEZUKHOV",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FRONTIER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARTHRITIS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "KNOWLEDGE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NESVITSKI",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OTHERWISE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ABSOLUTELY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMPROMISE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INTERESTING",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LAD",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLOT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SOLE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EDGES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GAUZE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LAUGH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NURSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHOOK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WORTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AUGUST",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BEAUTY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CENTER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CHARGE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HEAVEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MASSES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPRING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SQUARE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WEIGHT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CELLULAR",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "AGREEMENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEAL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FULLY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HEADS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHARE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MEXICO",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHEATH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ASSUMED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DERIVED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GERMANY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "JOURNEY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MICHAEL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WRITING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ELEMENTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENLARGED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SEPARATE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VISITORS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COPYRIGHT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ORGANIZED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUGGESTED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "YESTERDAY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CHARACTERS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INCREASING",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SKY",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TRUST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WRIST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GARDEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARRIVAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BILIBIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OBVIOUS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BACILLUS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DARKNESS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DREADFUL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENTERING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "POLICIES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONSCIOUS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RETURNING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "APPARENTLY",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMMERCIAL",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONTAINING",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "APPROACHING",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CYST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DIDN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RATE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WARS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIMBS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "START",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "YOUTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FREELY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GAZING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GROUPS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "THROAT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEFENSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DETAILS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOLLOWS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "KURAGIN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROMISE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONFUSED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIGHTING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PREVIOUS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REFERRED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUBJECTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANNOUNCED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IMPRESSION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OCCURRENCE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CYSTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FEMUR",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FINAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WORSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DRIVEN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RELIEF",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TONGUE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ATTACKS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MARSHAL",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPANISH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WISHING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANIMATED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BRANCHES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEMANDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOREHEAD",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRESSING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SQUADRON",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SURGICAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXPECTING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INFECTIVE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INTENTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MENTIONED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SACRIFICE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IMMIGRATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OPPORTUNITY",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BELL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COST",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEBT",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GATE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SLOW",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADMIT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GREEN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPACE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STERN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WIDELY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DIFFUSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NUMBERS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ATTACKED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DOCTRINE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SCARCELY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TUBERCLE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACCUSTOMED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HISTORICAL",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INTERESTED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PARLIAMENT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DOG",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LOUD",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NINE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FAITH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FALSE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MONTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NOTES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SERVE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHIPS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VIEWS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACTUAL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BOSTON",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIBRES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HORROR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUPPER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ASHAMED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FORGIVE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GERMANS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HAPPENS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REASONS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WILLIAM",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FRACTURE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "KARATAEV",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXISTENCE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FORGOTTEN",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PERMANENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMMANDERS",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DETERMINED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INDUSTRIES",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IRRITATION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BIT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GUN",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WOLF",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FATAL",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MOIST",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TAXES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TEXAS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADVICE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CEASED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENTIRE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FAILED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LENGTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SERVED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANXIOUS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONDUCT",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MANAGED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRESENTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUFFERED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADVANTAGE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COLONISTS",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SERIOUSLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROTECTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RECOGNISED",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "JOIN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MINE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLOAK",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEBTS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MIXED",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHAPE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STOUT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARMIES",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COLUMN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DOMAIN",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FEARED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPRANG",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CALLING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLOTHES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CREATED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FORMING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HEAVILY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STEPPED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CHARMING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "KENTUCKY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXCELLENT",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LOUISIANA",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRACTICAL",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SPREADING",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMMISSION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXCITEMENT",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACID",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOND",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WINE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CLEAN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CRIME",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CROWN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EMPTY",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GRANT",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PIECE",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TIBIA",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CREDIT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXPECT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NARROW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUMMER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FEATURE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIFTEEN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ABSORBED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADMITTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BREAKING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DECISION",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LANGUAGE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PLANTING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ADMISSION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CURIOSITY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PROLONGED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INEVITABLE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONTRACTION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LEGISLATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WET",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EDGE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GOES",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NAIL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TORN",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FIFTH",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INNER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIVES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VOTES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ARREST",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HURRAH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MOTION",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PLAYED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SORROW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FINDING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GESTURE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HEALTHY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SCIENCE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHEATHS",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TRIUMPH",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VISIBLE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COMMONLY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONFINED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PRISONER",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUPPLIES",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEPARTURE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXPLAINED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INJECTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SATISFIED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EVERYWHERE",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MRS",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PAGE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANGER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BOOKS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FAMOUS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REFORM",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SEARCH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DROPPED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ESTATES",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PLAYING",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SUPPOSE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ENTRANCE",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GATHERED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INSISTED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MISTAKEN",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PATIENTS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PHYSICAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PLANTERS",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SITUATED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STRIKING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NATURALLY",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HUT",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RAW",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EARS",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VICE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WORE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BRAIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BURNS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RULES",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACTING",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DEEPER",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GENTLE",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ISSUED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ORGANS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SHADOW",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "FOREVER",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "GREATLY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "HURRIED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SWOLLEN",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "UTTERED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "WATCHED",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "APPROVAL",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "INTENDED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "MISSOURI",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "REACHING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONFUSION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXTENSION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RECEPTION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONCLUSION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ELECTRONIC",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LEADERSHIP",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DISAPPEARED",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EXPLANATION",
    "hint": "A 11-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "KILL",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IDEAS",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "OFFER",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TRAIN",
    "hint": "A 5-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACCEPT",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ANIMAL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "COLONY",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DANIEL",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PULLED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SIGHED",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SMOOTH",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "STUPID",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TERROR",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TRUSTS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "VENOUS",
    "hint": "A 6-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "DESTROY",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "TROUBLE",
    "hint": "A 7-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "ACQUIRED",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "NOTICING",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SYMPATHY",
    "hint": "A 8-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CONCLUDED",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "EDUCATION",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "IMMEDIATE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "SOMEWHERE",
    "hint": "A 9-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LEUCOCYTES",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "RESOLUTION",
    "hint": "A 10-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "BEG",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "LIP",
    "hint": "A 3-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "CART",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  },
  {
    "word": "PIPE",
    "hint": "A 4-letter English word. Think about its everyday meaning and how it is used.",
    "difficulty": "hard"
  }
];

const GAME_TIMES={easy:90,medium:60,hard:45},HIGH_SCORE_KEY="wordPuzzleHighScore",SETTINGS_KEY="wordPuzzleSettings";
const $=id=>document.getElementById(id);
const startScreen=$("startScreen"),gameScreen=$("gameScreen"),gameOverScreen=$("gameOverScreen"),difficultySelect=$("difficulty"),settingsBtn=$("settingsBtn"),settingsModal=$("settingsModal"),settingsDifficulty=$("settingsDifficulty"),settingsSound=$("settingsSound"),closeSettingsBtn=$("closeSettingsBtn"),saveSettingsBtn=$("saveSettingsBtn"),startBtn=$("startBtn"),startHighScore=$("startHighScore"),difficultyLabel=$("difficultyLabel"),scrambledWordElement=$("scrambled-word"),hintElement=$("hint"),answerInput=$("answer"),scoreElement=$("score"),timerElement=$("timer"),levelElement=$("level"),messageElement=$("message"),checkBtn=$("checkBtn"),skipBtn=$("skipBtn"),restartBtn=$("restartBtn"),soundBtn=$("soundBtn"),gameOverTitle=$("gameOverTitle"),finalMessage=$("finalMessage"),finalScore=$("finalScore"),newRecord=$("newRecord"),playAgainBtn=$("playAgainBtn"),changeDifficultyBtn=$("changeDifficultyBtn");
let currentWord="",score=0,level=1,timeLeft=60,timerInterval=null,nextWordTimeout=null,remainingWords=[],currentDifficulty="medium",gameActive=false,answering=false,soundEnabled=true,audioContext=null;

window.wordPuzzleRevealLetter = function () {
  return gameActive ? currentWord.charAt(0) : null;
};

window.wordPuzzleAddTime = function (seconds) {
  if (!gameActive) return false;

  timeLeft += seconds;
  timerElement.textContent = timeLeft;
  return true;
};

function loadSettings(){try{const saved=JSON.parse(localStorage.getItem(SETTINGS_KEY)||"{}");if(["easy","medium","hard"].includes(saved.difficulty))difficultySelect.value=saved.difficulty;if(typeof saved.soundEnabled==="boolean")soundEnabled=saved.soundEnabled;}catch(e){}settingsDifficulty.value=difficultySelect.value;settingsSound.checked=soundEnabled;updateSoundButton();}
function saveSettings(){if(["easy","medium","hard"].includes(settingsDifficulty.value))difficultySelect.value=settingsDifficulty.value;soundEnabled=settingsSound.checked;try{localStorage.setItem(SETTINGS_KEY,JSON.stringify({difficulty:difficultySelect.value,soundEnabled}));}catch(e){}updateSoundButton();updateHighScoreDisplay();closeSettings();messageElement.textContent=gameActive?"Settings saved. Difficulty applies to your next game.":"Settings saved!";messageElement.className="notice";}
function updateSoundButton(){soundBtn.textContent=soundEnabled?"🔊 Sound: On":"🔇 Sound: Off";soundBtn.setAttribute("aria-pressed",String(soundEnabled));}
function openSettings(){settingsDifficulty.value=difficultySelect.value;settingsSound.checked=soundEnabled;settingsModal.hidden=false;settingsBtn.setAttribute("aria-expanded","true");}function closeSettings(){settingsModal.hidden=true;settingsBtn.setAttribute("aria-expanded","false");}
function getHighScore(){try{return Number(localStorage.getItem(HIGH_SCORE_KEY))||0;}catch(e){return 0;}}function updateHighScoreDisplay(){startHighScore.textContent=`Best score: ${getHighScore()}`;}
function playSound(frequency,duration=.12,type="sine"){if(!soundEnabled)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioContext=audioContext||new AC();if(audioContext.state==="suspended")audioContext.resume();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type;o.frequency.value=frequency;g.gain.setValueAtTime(.08,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+duration);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+duration);}catch(e){}}
function scramble(word){if(word.length<2)return word;let a=word.split(""),s=word;for(let n=0;n<20&&s===word;n++){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}s=a.join("");}return s===word?word.slice(1)+word[0]:s;}
function showScreen(target){startScreen.hidden=target!==startScreen;gameScreen.hidden=target!==gameScreen;gameOverScreen.hidden=target!==gameOverScreen;}
function loadNewWord(){if(!gameActive)return;if(!remainingWords.length){endGame("You completed every word in this difficulty!");return;}const i=Math.floor(Math.random()*remainingWords.length),item=remainingWords.splice(i,1)[0];currentWord=item.word;scrambledWordElement.textContent=scramble(currentWord);hintElement.textContent=item.hint;answerInput.value="";messageElement.textContent="";messageElement.className="";answering=false;checkBtn.disabled=false;skipBtn.disabled=false;}


async function checkAnswer() {
    if (!gameActive || answering) return;

    const answer = answerInput.value.trim().toUpperCase();

    if (!answer) {
        messageElement.textContent = "Please enter an answer first.";
        messageElement.className = "notice";
        return;
    }

    if (answer === currentWord) {
        answering = true;

        score += 10;
        level = Math.floor(score / 30) + 1;

        scoreElement.textContent = score;
        levelElement.textContent = level;

        messageElement.textContent = "Correct! Well done! 🎉";
        messageElement.className = "success";

        checkBtn.disabled = true;
        skipBtn.disabled = true;

        playSound(660, .12);
        setTimeout(() => playSound(880, .16), 110);

        // Submit the correct answer to Firebase.
        try {
            if (
                window.wordPuzzleCloud &&
                typeof window.wordPuzzleCloud.recordCorrectAnswer === "function"
            ) {
                await window.wordPuzzleCloud.recordCorrectAnswer();

                console.log(
                    "Leaderboard score submitted successfully!"
                );
            } else {
                console.warn(
                    "Firebase player service is not available."
                );
            }
        } catch (error) {
            console.error(
                "Firebase score submission failed:",
                error
            );
        }

        nextWordTimeout = setTimeout(loadNewWord, 750);

    } else {
        messageElement.textContent = "Not quite. Try again!";
        messageElement.className = "error";
        answerInput.select();

        playSound(220, .2, "triangle");
    }
}


function skipWord() {
  if (!gameActive || answering) return;

  clearTimeout(nextWordTimeout);

  messageElement.textContent = "Word skipped!";
  messageElement.className = "notice";

  playSound(300, 0.1, "triangle");

  loadNewWord();
}

function startTimer(){clearInterval(timerInterval);timerInterval=setInterval(()=>{if(!gameActive)return;timeLeft--;timerElement.textContent=timeLeft;if(timeLeft<=10&&timeLeft>0)playSound(440,.05,"square");if(timeLeft<=0)endGame("Time is up!");},1000);}
function endGame(reason){if(!gameActive)return;gameActive=false;answering=false;clearInterval(timerInterval);clearTimeout(nextWordTimeout);const best=getHighScore(),record=score>best;if(record){try{localStorage.setItem(HIGH_SCORE_KEY,String(score));}catch(e){}}gameOverTitle.textContent=timeLeft<=0?"⏰ Time's Up!":"🎉 Game Finished!";finalMessage.textContent=reason;finalScore.textContent=`Your score: ${score} | Level reached: ${level}`;newRecord.textContent=record?"🏆 New high score!":`Best score: ${Math.max(best,score)}`;playSound(record?880:300,.25);updateHighScoreDisplay();showScreen(gameOverScreen);
// Native Android bridge: request an interstitial only after the results are visible.
try {
  if (window.AndroidAds && typeof window.AndroidAds.showInterstitial === "function") {
    window.AndroidAds.showInterstitial();
  }
} catch (error) {
  console.warn("Ad request was unavailable:", error);
}}
function startGame(){clearInterval(timerInterval);clearTimeout(nextWordTimeout);currentDifficulty=difficultySelect.value;timeLeft=GAME_TIMES[currentDifficulty];score=0;level=1;currentWord="";answering=false;gameActive=true;remainingWords=wordBank.filter(x=>x.difficulty===currentDifficulty).map(x=>({...x}));scoreElement.textContent=score;timerElement.textContent=timeLeft;levelElement.textContent=level;difficultyLabel.textContent=`Difficulty: ${currentDifficulty[0].toUpperCase()+currentDifficulty.slice(1)}`;answerInput.disabled=false;checkBtn.disabled=false;skipBtn.disabled=false;showScreen(gameScreen);loadNewWord();startTimer();}
startBtn.addEventListener("click",startGame);checkBtn.addEventListener("click",checkAnswer);skipBtn.addEventListener("click",skipWord);restartBtn.addEventListener("click",startGame);playAgainBtn.addEventListener("click",startGame);changeDifficultyBtn.addEventListener("click",()=>{clearInterval(timerInterval);clearTimeout(nextWordTimeout);gameActive=false;updateHighScoreDisplay();showScreen(startScreen);});soundBtn.addEventListener("click",()=>{soundEnabled=!soundEnabled;settingsSound.checked=soundEnabled;updateSoundButton();try{localStorage.setItem(SETTINGS_KEY,JSON.stringify({difficulty:difficultySelect.value,soundEnabled}));}catch(e){}});settingsBtn.addEventListener("click",openSettings);closeSettingsBtn.addEventListener("click",closeSettings);saveSettingsBtn.addEventListener("click",saveSettings);settingsModal.addEventListener("click",e=>{if(e.target===settingsModal)closeSettings();});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!settingsModal.hidden)closeSettings();if(e.key==="Enter"&&document.activeElement===answerInput)checkAnswer();});difficultySelect.addEventListener("change",()=>{settingsDifficulty.value=difficultySelect.value;updateHighScoreDisplay();try{localStorage.setItem(SETTINGS_KEY,JSON.stringify({difficulty:difficultySelect.value,soundEnabled}));}catch(e){}});
loadSettings();updateHighScoreDisplay();showScreen(startScreen);
// =====================================
// WORD PUZZLE WELCOME SCREEN
// =====================================

function showWelcomeScreen() {

    if (!currentPlayerData) return;

    // Prevent duplicate screens
    if (document.getElementById("welcomeScreen")) return;

    const style = document.createElement("style");

    style.textContent = `
    #welcomeScreen {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: linear-gradient(135deg, #0f172a, #312e81, #581c87);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        font-family: Arial, sans-serif;
        color: white;
        text-align: center;
    }

    .welcome-card {
        width: 100%;
        max-width: 430px;
        padding: 35px 25px;
        border-radius: 25px;
        background: rgba(255,255,255,0.10);
        border: 1px solid rgba(255,255,255,0.2);
        backdrop-filter: blur(15px);
        box-shadow: 0 20px 50px rgba(0,0,0,0.3);
        animation: welcomeAppear 0.7s ease;
    }

    .welcome-logo {
        font-size: 65px;
        margin-bottom: 10px;
    }

    .welcome-card h1 {
        font-size: 32px;
        margin: 10px 0;
    }

    .welcome-card p {
        color: #ddd6fe;
        line-height: 1.6;
    }

    .welcome-player {
        background: rgba(255,255,255,0.12);
        padding: 15px;
        border-radius: 15px;
        margin: 25px 0;
    }

    .welcome-coins {
        color: #facc15;
        font-size: 20px;
        font-weight: bold;
        margin: 12px;
    }

    .welcome-button {
        width: 100%;
        padding: 16px;
        border: none;
        border-radius: 14px;
        background: linear-gradient(90deg,#8b5cf6,#6366f1);
        color: white;
        font-size: 17px;
        font-weight: bold;
        cursor: pointer;
        margin-top: 15px;
    }

    .welcome-button:hover {
        transform: scale(1.03);
    }

    .welcome-secondary {
        background: rgba(255,255,255,0.12);
    }

    @keyframes welcomeAppear {
        from {
            opacity: 0;
            transform: translateY(30px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }
    `;

    document.head.appendChild(style);

    const screen = document.createElement("div");

    screen.id = "welcomeScreen";

    screen.innerHTML = `
        <div class="welcome-card">

            <div class="welcome-logo">🧩</div>

            <h1>WORD PUZZLE</h1>

            <p>Welcome to the ultimate word challenge!</p>

            <div class="welcome-player">

                <h3>Welcome, ${escapeWelcomeText(
                    currentPlayerData.displayName
                )}!</h3>

                <div class="welcome-coins">
                    🪙 ${Number(currentPlayerData.coins) || 0} Coins
                </div>

                <p>Your puzzle adventure starts here.</p>

            </div>

            <button class="welcome-button" id="welcomeStart">
                🎮 START PLAYING
            </button>

            <button class="welcome-button welcome-secondary"
                id="welcomeProfile">
                👤 MY PROFILE
            </button>

        </div>
    `;

    document.body.appendChild(screen);

    document.getElementById("welcomeStart")
        .addEventListener("click", () => {

            screen.remove();

        });

document.getElementById("welcomeProfile")
    .addEventListener("click", () => {

        showPlayerProfile();

    });

}

function escapeWelcomeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}
// =====================================
// PLAYER PROFILE SYSTEM
// =====================================

function showPlayerProfile() {

    if (!currentPlayer || !currentPlayerData) return;

    const oldProfile = document.getElementById("playerProfile");

    if (oldProfile) oldProfile.remove();

    const player = currentPlayerData;

    const profile = document.createElement("div");

    profile.id = "playerProfile";

    profile.style.cssText = `
        position:fixed;
        inset:0;
        z-index:100000;
        background:linear-gradient(135deg,#0f172a,#312e81);
        color:white;
        padding:25px;
        overflow-y:auto;
        font-family:Arial,sans-serif;
    `;

    profile.innerHTML = `
        <div style="
            max-width:500px;
            margin:30px auto;
            background:rgba(255,255,255,0.10);
            padding:25px;
            border-radius:22px;
        ">

            <div style="text-align:center">

                <div style="font-size:65px">👤</div>

                <h1>PLAYER PROFILE</h1>

                <h2>${escapeWelcomeText(player.displayName)}</h2>

                <p style="color:#c4b5fd">
                    Your Word Puzzle account
                </p>

            </div>

            <hr style="border-color:#ffffff30">

            <div style="line-height:2.5;font-size:16px">

                <p>🆔 <b>Player ID:</b>
                <span style="font-size:11px;word-break:break-all">
                    ${escapeWelcomeText(currentPlayer.uid)}
                </span></p>

                <p>🪙 <b>Coins:</b> ${Number(player.coins) || 0}</p>

                <p>🎮 <b>Games Played:</b>
                ${Number(player.gamesPlayed) || 0}</p>

                <p>⭐ <b>Total Score:</b>
                ${Number(player.totalScore) || 0}</p>

                <p>🏆 <b>High Score:</b>
                ${Number(player.highScore) || 0}</p>

                <p>✅ <b>Correct Answers:</b>
                ${Number(player.correctAnswers) || 0}</p>

                <p>🥇 <b>Achievements:</b>
                ${(Array.isArray(player.achievements)
                    ? player.achievements.length
                    : 0)}</p>

            </div>

            <button id="closePlayerProfile"
                style="
                    width:100%;
                    padding:15px;
                    margin-top:20px;
                    border:0;
                    border-radius:12px;
                    background:#8b5cf6;
                    color:white;
                    font-size:17px;
                    font-weight:bold;
                    cursor:pointer;
                ">
                BACK TO GAME
            </button>

        </div>
    `;

    document.body.appendChild(profile);

    document.getElementById("closePlayerProfile")
        .addEventListener("click", () => {

            profile.remove();

        });
      }

// ======================================
// LEADERBOARD SCREEN NAVIGATION
// ======================================

const leaderboardBtn = document.getElementById("leaderboardBtn");

const leaderboardBackBtn = document.getElementById("leaderboardBackBtn");

function showGameScreen(screenId) {
    document.querySelectorAll(".screen").forEach(screen => {
        screen.hidden = true;
    });

    const selectedScreen = document.getElementById(screenId);

    if (selectedScreen) {
        selectedScreen.hidden = false;
    }
}

// Open leaderboard
leaderboardBtn?.addEventListener("click", () => {
    showGameScreen("leaderboardScreen");

    console.log("Leaderboard screen opened!");
});

// Return to start screen
leaderboardBackBtn?.addEventListener("click", () => {
    showGameScreen("startScreen");
});
  

// ======================================
// FIREBASE LIVE LEADERBOARD + COUNTDOWN
// ======================================

const leaderboardList = document.getElementById("leaderboardList");
const leaderboardScreen = document.getElementById("leaderboardScreen");

// Create countdown display
const countdownBox = document.createElement("div");

countdownBox.id = "monthlyCountdown";

countdownBox.style.cssText = `
    background:#172554;
    color:white;
    padding:18px;
    border-radius:14px;
    text-align:center;
    margin:15px 0;
    font-weight:bold;
`;

countdownBox.innerHTML = `
    <div style="font-size:17px;margin-bottom:10px">
        ⏳ Monthly Competition Ends In
    </div>
    <div id="countdownTimer"
         style="font-size:22px;letter-spacing:1px">
        Loading countdown...
    </div>
`;

if (leaderboardList) {
    leaderboardList.parentNode.insertBefore(
        countdownBox,
        leaderboardList
    );
}

// Get current UTC month
function getMonthKey() {
    const now = new Date();

    return [
        now.getUTCFullYear(),
        String(now.getUTCMonth() + 1).padStart(2, "0")
    ].join("-");
}

// Get beginning of next month in UTC
function getNextMonth() {
    const now = new Date();

    return new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() + 1,
        1
    ));
}

// Update countdown every second
function updateMonthlyCountdown() {
    const now = new Date();
    const nextMonth = getNextMonth();

    let remaining = Math.max(
        0,
        nextMonth.getTime() - now.getTime()
    );

    const days = Math.floor(
        remaining / (1000 * 60 * 60 * 24)
    );

    remaining %= 1000 * 60 * 60 * 24;

    const hours = Math.floor(
        remaining / (1000 * 60 * 60)
    );

    remaining %= 1000 * 60 * 60;

    const minutes = Math.floor(
        remaining / (1000 * 60)
    );

    const seconds = Math.floor(
        (remaining % (1000 * 60)) / 1000
    );

    const timer = document.getElementById("countdownTimer");

    if (timer) {
        timer.textContent =
            `${days}d : ` +
            `${String(hours).padStart(2, "0")}h : ` +
            `${String(minutes).padStart(2, "0")}m : ` +
            `${String(seconds).padStart(2, "0")}s`;
    }
}

let activeLeaderboardMonth = getMonthKey();
let unsubscribeLeaderboard = null;

// Load Firebase leaderboard
function loadLeaderboard() {

    if (!leaderboardList) return;

    if (unsubscribeLeaderboard) {
        unsubscribeLeaderboard();
        unsubscribeLeaderboard = null;
    }

    activeLeaderboardMonth = getMonthKey();

    leaderboardList.textContent = "Loading leaderboard...";

    const playersRef = collection(db, "players");

    const leaderboardQuery = query(
        playersRef,
        where("scoreMonth", "==", activeLeaderboardMonth),
        orderBy("monthlyScore", "desc"),
        limit(10)
    );

    unsubscribeLeaderboard = onSnapshot(
        leaderboardQuery,

        snapshot => {

            leaderboardList.replaceChildren();

            if (snapshot.empty) {
                leaderboardList.textContent =
                    "No players have earned points this month yet.";
                return;
            }

            snapshot.docs.forEach((playerDoc, index) => {

                const player = playerDoc.data();

                const item = document.createElement("div");
                item.className = "leaderboard-item";

                const rank = document.createElement("span");
                rank.className = "leaderboard-rank";

                rank.textContent =
                    ["🥇", "🥈", "🥉"][index] ||
                    `#${index + 1}`;

                const name = document.createElement("span");
                name.className = "leaderboard-name";

                name.textContent =
                    player.displayName || "Anonymous Player";

                const score = document.createElement("span");
                score.className = "leaderboard-score";

                score.textContent =
                    `${Number(player.monthlyScore) || 0} pts`;

                item.append(rank, name, score);

                if (
                    currentPlayer &&
                    playerDoc.id === currentPlayer.uid
                ) {
                    item.style.border = "2px solid #4f46e5";
                    name.textContent += " (You)";
                }

                leaderboardList.appendChild(item);
            });
        },

        error => {

            console.error("Leaderboard error:", error);

            leaderboardList.textContent =
                "Unable to load leaderboard. Please try again.";
        }
    );
}

// Keep countdown and monthly leaderboard synchronized
function checkMonthlyReset() {

    updateMonthlyCountdown();

    const newMonth = getMonthKey();

    if (newMonth !== activeLeaderboardMonth) {
        loadLeaderboard();
    }
}

updateMonthlyCountdown();
loadLeaderboard();

setInterval(checkMonthlyReset, 1000);

console.log("Firebase leaderboard and countdown connected!");




