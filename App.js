import { StatusBar } from "expo-status-bar";
import { useState, useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Dimensions,
  Text,
  TouchableWithoutFeedback,
  Animated,
  Vibration,
} from "react-native";
import { Accelerometer } from "expo-sensors";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
const PLAYER_WIDTH = 50;
const PLAYER_HEIGHT = 50;

const BULLET_WIDTH = 10;
const BULLET_HEIGHT = 20;

const BLOCK_WIDTH = 40;
const BLOCK_HEIGHT = 40;

// Game constants
const INITIAL_SPAWN_RATE = 2000; // ms
const MIN_SPAWN_RATE = 500; // ms
const SPEED_INCREASE_INTERVAL = 10000; // ms
const SCORE_PER_BLOCK = 10;
const COMBO_TIMEOUT = 2000; // ms

function isColliding(a, b) {
  return (
    a.x < b.x + (b.width || BLOCK_WIDTH) &&
    a.x + (a.width || BULLET_WIDTH) > b.x &&
    a.y < b.y + (b.height || BLOCK_HEIGHT) &&
    a.y + (a.height || BULLET_HEIGHT) > b.y
  );
}

export default function App() {
  const [playerX, setPlayerX] = useState((screenWidth - PLAYER_WIDTH) / 2);
  const [bullets, setBullets] = useState([]);
  const [fallingBlocks, setFallingBlocks] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [comboTimer, setComboTimer] = useState(null);
  const [lives, setLives] = useState(3);
  const [gameStarted, setGameStarted] = useState(false);
  const [spawnRate, setSpawnRate] = useState(INITIAL_SPAWN_RATE);
  
  const playerAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  // Initialize game
  const initGame = () => {
    setPlayerX((screenWidth - PLAYER_WIDTH) / 2);
    setBullets([]);
    setFallingBlocks([]);
    setGameOver(false);
    setScore(0);
    setCombo(0);
    setLives(3);
    setSpawnRate(INITIAL_SPAWN_RATE);
    setGameStarted(true);
    
    if (comboTimer) {
      clearTimeout(comboTimer);
      setComboTimer(null);
    }
  };

  // Game difficulty increases over time
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const interval = setInterval(() => {
      setSpawnRate(prev => Math.max(MIN_SPAWN_RATE, prev - 100));
    }, SPEED_INCREASE_INTERVAL);

    return () => clearInterval(interval);
  }, [gameStarted, gameOver]);

  // Accelerometer controls
  useEffect(() => {
    if (!gameStarted) return;

    Accelerometer.setUpdateInterval(100);
    const subscription = Accelerometer.addListener(({ x }) => {
      const move = x * -30;
      setPlayerX((prevX) => {
        const nextX = prevX + move;
        return Math.max(0, Math.min(screenWidth - PLAYER_WIDTH, nextX));
      });
    });

    return () => subscription.remove();
  }, [gameStarted]);

  // Bullet movement
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const interval = setInterval(() => {
      setBullets((prevBullets) =>
        prevBullets
          .map((b) => ({ ...b, y: b.y - 15 }))
          .filter((b) => b.y + BULLET_HEIGHT > 0)
      );
    }, 50);

    return () => clearInterval(interval);
  }, [gameStarted, gameOver]);

  // Block spawning
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const interval = setInterval(() => {
      const blockTypes = [
        { color: "#FF6B6B", points: 10 }, // Red - normal
        { color: "#4ECDC4", points: 20 }, // Teal - bonus
        { color: "#FFD166", points: 30 }, // Yellow - rare
      ];
      
      const blockType = Math.random() < 0.1 ? blockTypes[2] : 
                       Math.random() < 0.3 ? blockTypes[1] : blockTypes[0];
      
      const block = {
        id: Date.now(),
        x: Math.random() * (screenWidth - BLOCK_WIDTH),
        y: -BLOCK_HEIGHT,
        color: blockType.color,
        points: blockType.points,
      };

      setFallingBlocks((prev) => [...prev, block]);
    }, spawnRate);

    return () => clearInterval(interval);
  }, [gameStarted, gameOver, spawnRate]);

  // Collision detection and game logic
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const interval = setInterval(() => {
      setFallingBlocks((prev) =>
        prev
          // Increased falling speed
          .map((b) => ({ ...b, y: b.y + 69000}))
          .filter((block) => {
            // Check bullet collisions
            const hitBullet = bullets.find(bullet => isColliding(bullet, block));
            
            if (hitBullet) {
              // Remove the bullet that hit
              setBullets((prev) => prev.filter((b) => b.id !== hitBullet.id));
              
              // Calculate score with combo bonus
              const comboMultiplier = Math.min(5, 1 + combo * 0.2);
              const pointsEarned = Math.floor(block.points * comboMultiplier);
              setScore(prev => {
                const newScore = prev + pointsEarned;
                if (newScore > highScore) setHighScore(newScore);
                return newScore;
              });
              
              // Combo system
              setCombo(prev => prev + 1);
              if (comboTimer) clearTimeout(comboTimer);
              setComboTimer(setTimeout(() => setCombo(0), COMBO_TIMEOUT));
              
              // Visual feedback
              Vibration.vibrate(50);
              
              return false; // Remove block
            }

            // Check player collision
            const playerBox = {
              x: playerX,
              y: screenHeight - PLAYER_HEIGHT - 20,
              width: PLAYER_WIDTH,
              height: PLAYER_HEIGHT,
            };

            if (isColliding(block, playerBox)) {
              setLives(prev => {
                const newLives = prev - 1;
                if (newLives <= 0) {
                  setGameOver(true);
                }
                
                // Shake animation when hit
                Animated.sequence([
                  Animated.timing(shakeAnim, {
                    toValue: 10,
                    duration: 100,
                    useNativeDriver: true,
                  }),
                  Animated.timing(shakeAnim, {
                    toValue: -10,
                    duration: 100,
                    useNativeDriver: true,
                  }),
                  Animated.timing(shakeAnim, {
                    toValue: 0,
                    duration: 100,
                    useNativeDriver: true,
                  }),
                ]).start();
                
                Vibration.vibrate(200);
                
                return newLives;
              });
              
              // Reset combo when hit
              setCombo(0);
              if (comboTimer) {
                clearTimeout(comboTimer);
                setComboTimer(null);
              }
              
              return false;
            }

            return block.y < screenHeight + 50;
          })
      );
    }, 50);

    return () => clearInterval(interval);
  }, [bullets, playerX, gameStarted, gameOver, combo, comboTimer, highScore, shakeAnim]);

  const handleBullets = () => {
    if (!gameStarted || gameOver) return;
    
    const newBullet = {
      id: Date.now(),
      x: playerX + PLAYER_WIDTH / 2 - BULLET_WIDTH / 2,
      y: screenHeight - PLAYER_HEIGHT - BULLET_HEIGHT * 2,
    };
    setBullets((prev) => [...prev, newBullet]);
    
    // Shooting animation
    Animated.sequence([
      Animated.timing(playerAnim, {
        toValue: -10,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(playerAnim, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Start screen
  if (!gameStarted) {
    return (
      <TouchableWithoutFeedback onPress={initGame}>
        <View style={styles.container}>
          <Text style={styles.title}>Tilt Shooter</Text>
          <Text style={styles.subtitle}>Tap to Start</Text>
          <Text style={styles.instruction}>
            Tilt to move{"\n"}
            Tap to shoot{"\n"}
            Destroy falling blocks{"\n"}
            Don't get hit!
          </Text>
          {highScore > 0 && (
            <Text style={styles.highScore}>High Score: {highScore}</Text>
          )}
        </View>
      </TouchableWithoutFeedback>
    );
  }

  // Game over screen
  if (gameOver) {
    return (
      <View style={styles.container}>
        <Text style={styles.gameOverText}>Game Over</Text>
        <Text style={styles.finalScore}>Score: {score}</Text>
        {score === highScore && score > 0 && (
          <Text style={styles.newHighScore}>New High Score! 🎉</Text>
        )}
        <TouchableWithoutFeedback onPress={initGame}>
          <View style={styles.restartButton}>
            <Text style={styles.restartText}>Play Again</Text>
          </View>
        </TouchableWithoutFeedback>
      </View>
    );
  }

  // Main game screen
  return (
    <TouchableWithoutFeedback onPress={handleBullets}>
      <View style={styles.container}>
        {/* HUD */}
        <View style={styles.hud}>
          <Text style={styles.score}>Score: {score}</Text>
          <Text style={styles.highScore}>Best: {highScore}</Text>
          <View style={styles.hudRight}>
            {combo > 0 && <Text style={styles.combo}>Combo: x{combo}</Text>}
            <Text style={styles.lives}>Lives: {"❤️".repeat(lives)}</Text>
          </View>
        </View>

        {/* Game elements */}
        {fallingBlocks.map((block) => (
          <View
            key={block.id}
            style={[
              styles.fallingBlock,
              {
                top: block.y,
                left: block.x,
                backgroundColor: block.color,
              },
            ]}
          />
        ))}
        
        {bullets.map((b) => (
          <View
            key={b.id}
            style={[
              styles.bullet,
              {
                left: b.x,
                top: b.y,
              },
            ]}
          />
        ))}
        
        <Animated.View 
          style={[
            styles.player, 
            { 
              left: playerX,
              transform: [{ translateY: playerAnim }, { translateX: shakeAnim }]
            },
          ]} 
        />
        
        <Text style={styles.instruction}>Tilt your phone to move • Tap to shoot</Text>
        
        <StatusBar style="light" />
      </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    color: "#FFF",
    fontSize: 36,
    fontWeight: "bold",
    fontFamily: "Courier",
    marginBottom: 20,
  },
  subtitle: {
    color: "#4ECDC4",
    fontSize: 24,
    fontFamily: "Courier",
    marginBottom: 40,
  },
  instruction: {
    color: "#AAA",
    fontFamily: "Courier",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    position: "absolute",
    bottom: 30,
  },
  player: {
    position: "absolute",
    bottom: 20,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    backgroundColor: "#FFF",
    borderRadius: 8,
    shadowColor: "#4ECDC4",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
  },
  bullet: {
    position: "absolute",
    width: BULLET_WIDTH,
    height: BULLET_HEIGHT,
    backgroundColor: "#4ECDC4",
    borderRadius: 2,
  },
  fallingBlock: {
    position: "absolute",
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
    borderRadius: 6,
    shadowColor: "#FFF",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 3,
  },
  hud: {
    position: "absolute",
    top: 50,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  score: {
    color: "#FFF",
    fontFamily: "Courier",
    fontSize: 16,
    fontWeight: "bold",
  },
  highScore: {
    color: "#AAA",
    fontFamily: "Courier",
    fontSize: 16,
  },
  hudRight: {
    alignItems: "flex-end",
  },
  combo: {
    color: "#FFD166",
    fontFamily: "Courier",
    fontSize: 16,
    fontWeight: "bold",
  },
  lives: {
    color: "#FF6B6B",
    fontFamily: "Courier",
    fontSize: 16,
    marginTop: 5,
  },
  gameOverText: {
    color: "#FFF",
    fontSize: 36,
    fontWeight: "bold",
    fontFamily: "Courier",
    marginBottom: 20,
  },
  finalScore: {
    color: "#4ECDC4",
    fontSize: 24,
    fontFamily: "Courier",
    marginBottom: 10,
  },
  newHighScore: {
    color: "#FFD166",
    fontSize: 18,
    fontFamily: "Courier",
    marginBottom: 30,
  },
  restartButton: {
    backgroundColor: "#4ECDC4",
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    marginTop: 20,
  },
  restartText: {
    color: "#000",
    fontSize: 18,
    fontWeight: "bold",
    fontFamily: "Courier",
  },
});