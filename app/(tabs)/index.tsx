import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Dimensions, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Accelerometer } from 'expo-sensors';

const SCREEN_WIDTH = Dimensions.get('window').width;
const SCREEN_HEIGHT = Dimensions.get('window').height;

const SPACESHIP_SIZE = 75; 
const ASTEROID_SIZE = 45; 
const BOOSTER_SIZE = 30; 
const SPACESHIP_Y = SCREEN_HEIGHT - 200; 
const LASER_WIDTH = 4;
const LASER_HEIGHT = 25;

const NUM_STARS = 50;
const STARS = Array.from({ length: NUM_STARS }).map(() => ({
  x: Math.random() * SCREEN_WIDTH,
  y: Math.random() * SCREEN_HEIGHT,
  size: Math.random() * 3 + 1,
  opacity: Math.random() * 0.8 + 0.2, 
}));

export default function SpaceEscapeHome() {
  const [gameState, setGameState] = useState('menu'); 
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  
  const [asteroidY, setAsteroidY] = useState(0);
  const [asteroidX, setAsteroidX] = useState(0);
  
  const [boosterY, setBoosterY] = useState(-2000); 
  const [boosterX, setBoosterX] = useState(0);
  const [isBoosted, setIsBoosted] = useState(false);
  const boostTimerRef = useRef(null); 

  const [spaceshipX, setSpaceshipX] = useState(SCREEN_WIDTH / 2 - SPACESHIP_SIZE / 2);
  const [starOffset, setStarOffset] = useState(0);
  
  const [lasers, setLasers] = useState([]);
  
  // --- UPDATED: SMOOTH SENSOR TRACKING ---
  const tiltX = useRef(0); // Raw, jittery sensor data
  const smoothedTiltX = useRef(0); // The "shock absorber" smoothed data
  const lastFireTime = useRef(0);

  useEffect(() => {
    const loadHighScore = async () => {
      try {
        const savedScore = await AsyncStorage.getItem('highScore');
        if (savedScore !== null) setHighScore(parseInt(savedScore, 10));
      } catch (error) { console.log("Error loading high score", error); }
    };
    loadHighScore();
  }, []);

  const saveHighScore = async (newScore) => {
    try { await AsyncStorage.setItem('highScore', newScore.toString()); } 
    catch (error) { console.log("Error saving high score", error); }
  };

  const startGame = () => {
    setScore(0);
    setAsteroidY(-ASTEROID_SIZE); 
    setAsteroidX(Math.random() * (SCREEN_WIDTH - ASTEROID_SIZE)); 
    
    setBoosterY(-2000 - Math.random() * 4000); 
    setBoosterX(Math.random() * (SCREEN_WIDTH - BOOSTER_SIZE));
    setIsBoosted(false);
    if (boostTimerRef.current) clearTimeout(boostTimerRef.current);

    setSpaceshipX(SCREEN_WIDTH / 2 - SPACESHIP_SIZE / 2); 
    setStarOffset(0); 
    setLasers([]); 
    
    tiltX.current = 0;
    smoothedTiltX.current = 0;

    setGameState('playing');
  };

  const moveLeft = () => setSpaceshipX(prevX => Math.max(0, prevX - (isBoosted ? 60 : 20)));
  const moveRight = () => setSpaceshipX(prevX => Math.min(SCREEN_WIDTH - SPACESHIP_SIZE, prevX + (isBoosted ? 60 : 20)));

  const fireLaser = () => {
    if (score < 50) return;
    if (Date.now() - lastFireTime.current < 250) return;
    lastFireTime.current = Date.now();

    const numLasers = Math.min(4, Math.floor(score / 50));
    const centerX = spaceshipX + SPACESHIP_SIZE / 2 - (LASER_WIDTH / 2);
    const newLasers = [];
    const idBase = Date.now();

    if (numLasers === 1) {
      newLasers.push({ id: idBase, x: centerX, y: SPACESHIP_Y });
    } else if (numLasers === 2) {
      newLasers.push({ id: idBase + 1, x: centerX - 12, y: SPACESHIP_Y });
      newLasers.push({ id: idBase + 2, x: centerX + 12, y: SPACESHIP_Y });
    } else if (numLasers === 3) {
      newLasers.push({ id: idBase + 1, x: centerX - 20, y: SPACESHIP_Y + 10 }); 
      newLasers.push({ id: idBase + 2, x: centerX, y: SPACESHIP_Y });
      newLasers.push({ id: idBase + 3, x: centerX + 20, y: SPACESHIP_Y + 10 });
    } else if (numLasers >= 4) {
      newLasers.push({ id: idBase + 1, x: centerX - 25, y: SPACESHIP_Y + 15 });
      newLasers.push({ id: idBase + 2, x: centerX - 8, y: SPACESHIP_Y });
      newLasers.push({ id: idBase + 3, x: centerX + 8, y: SPACESHIP_Y });
      newLasers.push({ id: idBase + 4, x: centerX + 25, y: SPACESHIP_Y + 15 });
    }

    setLasers(prev => [...prev, ...newLasers]);
  };

  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleKeyDown = (e) => {
        if (e.key === 'ArrowLeft') moveLeft();
        if (e.key === 'ArrowRight') moveRight();
        if (e.key === ' ') fireLaser(); 
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [spaceshipX, score, isBoosted]); 

  // --- BUG FIX: ONLY LOAD NATIVE SENSORS ON MOBILE ---
  useEffect(() => {
    let subscription;
    if (gameState === 'playing' && Platform.OS !== 'web') {
      Accelerometer.setUpdateInterval(16); // 60 FPS update rate
      subscription = Accelerometer.addListener(({ x }) => { 
        tiltX.current = x; // Capture raw data
      });
    }
    return () => { if (subscription) subscription.remove(); };
  }, [gameState]);

  // --- MAIN GAME LOOP ---
  useEffect(() => {
    if (gameState !== 'playing') return;

    const animationFrameId = requestAnimationFrame(() => {
      const currentFallSpeed = isBoosted ? 24 : 8; 
      
      let currentAsteroidY = asteroidY + currentFallSpeed;
      let currentAsteroidX = asteroidX;
      const newBoosterY = boosterY + currentFallSpeed;
      
      setStarOffset(prev => prev + (isBoosted ? 6 : 2)); 

      // --- SMOOTH LERP MATH LOGIC ---
      // This glides the smooth variable toward the raw, jittery variable by 15% every frame
      smoothedTiltX.current += (tiltX.current - smoothedTiltX.current) * 0.15;

      setSpaceshipX(prevX => {
        let moveAmount = 0;
        // Use the SMOOTHED value instead of the raw tilt value
        if (Math.abs(smoothedTiltX.current) > 0.05) {
          moveAmount = smoothedTiltX.current * (isBoosted ? -75 : -25); 
        }
        return Math.max(0, Math.min(SCREEN_WIDTH - SPACESHIP_SIZE, prevX + moveAmount));
      });

      // Laser Movement & Collision
      let asteroidDestroyedByLaser = false;
      const updatedLasers = lasers
        .map(l => ({ ...l, y: l.y - 15 })) 
        .filter(l => {
          if (l.y < -50) return false; 
          if (
            !asteroidDestroyedByLaser && 
            l.y <= currentAsteroidY + ASTEROID_SIZE &&
            l.y + LASER_HEIGHT >= currentAsteroidY &&
            l.x + LASER_WIDTH >= currentAsteroidX &&
            l.x <= currentAsteroidX + ASTEROID_SIZE
          ) {
            asteroidDestroyedByLaser = true;
            return false; 
          }
          return true;
        });

      if (asteroidDestroyedByLaser) {
        setScore(prev => prev + 2); 
        currentAsteroidY = -ASTEROID_SIZE;
        currentAsteroidX = Math.random() * (SCREEN_WIDTH - ASTEROID_SIZE);
        setAsteroidX(currentAsteroidX); 
      }

      setLasers(updatedLasers); 

      // Booster Collision
      if (
        newBoosterY + BOOSTER_SIZE >= SPACESHIP_Y &&            
        newBoosterY <= SPACESHIP_Y + SPACESHIP_SIZE &&           
        boosterX + BOOSTER_SIZE >= spaceshipX &&                
        boosterX <= spaceshipX + SPACESHIP_SIZE                  
      ) {
        setIsBoosted(true);
        setBoosterY(-3000 - Math.random() * 4000); 
        
        if (boostTimerRef.current) clearTimeout(boostTimerRef.current);
        boostTimerRef.current = setTimeout(() => {
          setIsBoosted(false);
        }, 10000);
      } else if (newBoosterY > SCREEN_HEIGHT) {
        setBoosterY(-2000 - Math.random() * 4000);
        setBoosterX(Math.random() * (SCREEN_WIDTH - BOOSTER_SIZE));
      } else {
        setBoosterY(newBoosterY);
      }

      // Ship to Asteroid Collision
      if (
        currentAsteroidY + ASTEROID_SIZE >= SPACESHIP_Y &&            
        currentAsteroidY <= SPACESHIP_Y + SPACESHIP_SIZE &&           
        currentAsteroidX + ASTEROID_SIZE >= spaceshipX &&                
        currentAsteroidX <= spaceshipX + SPACESHIP_SIZE                  
      ) {
        if (isBoosted) {
          setScore(prev => prev + 5); 
          currentAsteroidY = -ASTEROID_SIZE; 
          setAsteroidX(Math.random() * (SCREEN_WIDTH - ASTEROID_SIZE));
        } else {
          if (score > highScore) { setHighScore(score); saveHighScore(score); }
          setGameState('gameover'); 
          return; 
        }
      } else if (currentAsteroidY > SCREEN_HEIGHT) {
        setScore(prevScore => prevScore + 1); 
        currentAsteroidY = -ASTEROID_SIZE; 
        setAsteroidX(Math.random() * (SCREEN_WIDTH - ASTEROID_SIZE)); 
      }
      
      setAsteroidY(currentAsteroidY); 
    });

    return () => cancelAnimationFrame(animationFrameId);

  }, [asteroidY, asteroidX, spaceshipX, boosterY, boosterX, gameState, score, highScore, isBoosted, lasers]); 

  const canFire = score >= 50;

  return (
    <View style={styles.container}>
      
      <View style={StyleSheet.absoluteFill}>
        {STARS.map((star, index) => (
          <View 
            key={index} 
            style={[styles.star, { left: star.x, top: (star.y + starOffset) % SCREEN_HEIGHT, width: star.size, height: star.size, opacity: star.opacity }]} 
          />
        ))}
      </View>

      {gameState === 'menu' && (
        <View style={styles.centerContent}>
          <Text style={styles.title}>Space Escape Runner</Text>
          <Text style={styles.menuHighScore}>HIGH SCORE: {highScore}</Text>
          <TouchableOpacity style={styles.button} onPress={startGame}>
            <Text style={styles.buttonText}>START GAME</Text>
          </TouchableOpacity>
        </View>
      )}

      {gameState === 'gameover' && (
        <View style={styles.centerContent}>
          <Text style={styles.gameOverText}>GAME OVER!</Text>
          <View style={styles.scoreBoardRow}>
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>SCORE</Text>
              <Text style={styles.scoreValue}>{score}</Text>
            </View>
            <View style={styles.scoreCard}>
              <Text style={styles.scoreLabel}>BEST</Text>
              <Text style={styles.scoreValue}>{highScore}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.button} onPress={startGame}>
            <Text style={styles.buttonText}>PLAY AGAIN</Text>
          </TouchableOpacity>
        </View>
      )}

      {gameState === 'playing' && (
        <View style={styles.gameArea}>
          <Text style={styles.liveScore}>Score: {score}</Text>
          {isBoosted && <Text style={styles.boostAlert}>BOOST ACTIVE!</Text>}
          
          {canFire && (
            <Text style={styles.weaponAlert}>
               LASERS: Lvl {Math.min(4, Math.floor(score / 50))}
            </Text>
          )}

          {lasers.map(laser => (
            <View key={laser.id} style={[styles.laser, { top: laser.y, left: laser.x }]} />
          ))}

          <View style={[styles.asteroid, { top: asteroidY, left: asteroidX }]}>
             <View style={[styles.crater, styles.crater1]} />
             <View style={[styles.crater, styles.crater2]} />
             <View style={[styles.crater, styles.crater3]} />
          </View>

          <View style={[styles.booster, { top: boosterY, left: boosterX }]} />

          <View style={[styles.spaceshipContainer, { top: SPACESHIP_Y, left: spaceshipX }]}>
            {isBoosted && <View style={styles.shield} />}
            <View style={styles.wingContainer}>
              <View style={[styles.wing, styles.wingLeft]} />
              <View style={styles.sideBooster}>
                <View style={[styles.fireOuter, { height: 10 + Math.random() * 15 }]} />
              </View>
            </View>
            <View style={styles.fuselage}>
              <View style={styles.noseCone} />
              <View style={styles.cockpit} />
              <View style={styles.armorPlate} />
              <View style={styles.mainEngine}>
                <View style={[styles.fireOuter, { height: (isBoosted ? 60 : 25) + Math.random() * 20, width: 14 }]} />
                <View style={[styles.fireInner, { height: (isBoosted ? 45 : 15) + Math.random() * 10, width: 8 }]} />
              </View>
            </View>
            <View style={styles.wingContainer}>
              <View style={[styles.wing, styles.wingRight]} />
              <View style={styles.sideBooster}>
                <View style={[styles.fireOuter, { height: 10 + Math.random() * 15 }]} />
              </View>
            </View>
          </View>

          <View style={styles.controls}>
            
            <View style={styles.directionalControls}>
              <TouchableOpacity style={styles.dirButton} onPress={moveLeft}>
                <Text style={styles.dirButtonText}>&lt;</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dirButton} onPress={moveRight}>
                <Text style={styles.dirButtonText}>&gt;</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity 
              style={[styles.fireButton, !canFire && styles.fireButtonDisabled]} 
              onPress={fireLaser}
              disabled={!canFire} 
            >
              <Text style={[styles.fireButtonText, !canFire && styles.fireButtonTextDisabled]}>
                FIRE
              </Text>
            </TouchableOpacity>

          </View>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050B14' }, 
  centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  gameArea: { flex: 1 },
  star: { position: 'absolute', backgroundColor: '#FFFFFF', borderRadius: 50 },

  title: { fontSize: 32, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 20, textAlign: 'center', textShadowColor: '#38BDF8', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
  menuHighScore: { color: '#F59E0B', fontSize: 18, fontWeight: 'bold', letterSpacing: 2, marginBottom: 50 },
  gameOverText: { fontSize: 40, fontWeight: 'bold', color: '#EF4444', marginBottom: 30, textShadowColor: '#EF4444', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
  
  scoreBoardRow: { flexDirection: 'row', justifyContent: 'space-between', width: '90%', marginBottom: 60 },
  scoreCard: { backgroundColor: 'rgba(255, 255, 255, 0.1)', padding: 20, borderRadius: 15, alignItems: 'center', width: '48%' },
  scoreLabel: { color: '#94A3B8', fontSize: 14, letterSpacing: 2, marginBottom: 5 },
  scoreValue: { color: '#38BDF8', fontSize: 40, fontWeight: 'bold' },
  
  liveScore: { color: '#FFFFFF', fontSize: 24, fontWeight: 'bold', position: 'absolute', top: 50, alignSelf: 'center', zIndex: 10 },
  boostAlert: { color: '#38BDF8', fontSize: 20, fontWeight: 'bold', position: 'absolute', top: 80, alignSelf: 'center', zIndex: 10, textShadowColor: '#38BDF8', textShadowRadius: 10 },
  weaponAlert: { color: '#39FF14', fontSize: 16, fontWeight: 'bold', position: 'absolute', top: 110, alignSelf: 'center', zIndex: 10, letterSpacing: 2 },
  
  button: { backgroundColor: '#38BDF8', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 30 },
  buttonText: { color: '#0B0F19', fontSize: 18, fontWeight: 'bold', letterSpacing: 1 },
  
  asteroid: { position: 'absolute', width: ASTEROID_SIZE, height: ASTEROID_SIZE, backgroundColor: '#6B7280', borderRadius: 22, zIndex: 2 },
  crater: { position: 'absolute', backgroundColor: '#4B5563', borderRadius: 50 },
  crater1: { width: 14, height: 14, top: 6, left: 8 },
  crater2: { width: 8, height: 8, bottom: 8, right: 10 },
  crater3: { width: 18, height: 18, top: 22, left: 20 },

  booster: { position: 'absolute', width: BOOSTER_SIZE, height: BOOSTER_SIZE, backgroundColor: '#38BDF8', borderRadius: 5, transform: [{ rotate: '45deg' }], shadowColor: '#38BDF8', shadowOpacity: 1, shadowRadius: 10, elevation: 10, zIndex: 2 },
  shield: { position: 'absolute', width: SPACESHIP_SIZE + 30, height: SPACESHIP_SIZE + 30, backgroundColor: 'rgba(56, 189, 248, 0.2)', borderColor: '#38BDF8', borderWidth: 3, borderRadius: 100, top: -15, left: -15, zIndex: 10 },

  laser: { position: 'absolute', width: LASER_WIDTH, height: LASER_HEIGHT, backgroundColor: '#39FF14', borderRadius: 2, shadowColor: '#39FF14', shadowOpacity: 0.8, shadowRadius: 5, zIndex: 1 },

  spaceshipContainer: { position: 'absolute', width: SPACESHIP_SIZE, height: SPACESHIP_SIZE, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', zIndex: 5 },
  fuselage: { width: 32, height: 60, backgroundColor: '#CBD5E1', alignItems: 'center', zIndex: 2, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  noseCone: { width: 0, height: 0, borderLeftWidth: 16, borderRightWidth: 16, borderBottomWidth: 20, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#94A3B8', position: 'absolute', top: -20 },
  cockpit: { width: 14, height: 22, backgroundColor: '#06B6D4', borderRadius: 7, marginTop: 10, borderWidth: 1, borderColor: '#FFFFFF' },
  armorPlate: { width: 20, height: 10, backgroundColor: '#94A3B8', marginTop: 5, borderRadius: 2 },

  wingContainer: { alignItems: 'center', justifyContent: 'flex-end', height: 50 },
  wing: { width: 20, height: 40, backgroundColor: '#64748B' },
  wingLeft: { borderTopLeftRadius: 20, borderBottomLeftRadius: 5 },
  wingRight: { borderTopRightRadius: 20, borderBottomRightRadius: 5 },
  
  sideBooster: { width: 12, height: 15, backgroundColor: '#334155', borderBottomLeftRadius: 5, borderBottomRightRadius: 5, alignItems: 'center', position: 'absolute', bottom: -5 },
  mainEngine: { width: 20, height: 15, backgroundColor: '#1E293B', position: 'absolute', bottom: -10, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, alignItems: 'center' },
  fireOuter: { width: 8, backgroundColor: '#EA580C', position: 'absolute', top: '100%', borderBottomLeftRadius: 5, borderBottomRightRadius: 5 },
  fireInner: { backgroundColor: '#FDE047', position: 'absolute', top: '100%', borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },

  controls: { position: 'absolute', bottom: 40, flexDirection: 'row', width: '100%', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, zIndex: 20 },
  directionalControls: { flexDirection: 'row' },
  dirButton: { backgroundColor: 'rgba(56, 189, 248, 0.2)', borderWidth: 2, borderColor: '#38BDF8', width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  dirButtonText: { color: '#38BDF8', fontSize: 28, fontWeight: 'bold', paddingBottom: 5 },
  
  fireButton: { backgroundColor: 'rgba(57, 255, 20, 0.2)', borderWidth: 2, borderColor: '#39FF14', width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', shadowColor: '#39FF14', shadowOpacity: 0.5, shadowRadius: 10 },
  fireButtonDisabled: { backgroundColor: 'rgba(100, 116, 139, 0.2)', borderColor: '#475569', shadowOpacity: 0 },
  fireButtonText: { color: '#39FF14', fontSize: 16, fontWeight: 'bold', letterSpacing: 1 },
  fireButtonTextDisabled: { color: '#475569' }
});