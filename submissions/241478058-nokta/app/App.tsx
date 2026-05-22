import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Button, Text, ScrollView, SafeAreaView } from 'react-native';
import { Audio } from 'expo-av';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei/native';
import * as THREE from 'three';

// Performans için ses verisini doğrudan bellek referansına yazıyoruz.
let globalAudioLevel = 0;

function AvatarModel() {
  const { scene } = useGLTF(require('./avatar.glb'));
  const meshesRef = useRef<THREE.SkinnedMesh[]>([]);

  useEffect(() => {
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && (child as any).morphTargetDictionary) {
        meshes.push(child as THREE.SkinnedMesh);
      }
    });
    meshesRef.current = meshes;
  }, [scene]);

  useFrame(() => {
    if (meshesRef.current.length > 0) {
      meshesRef.current.forEach((mesh) => {
        const dict = mesh.morphTargetDictionary;
        const influences = mesh.morphTargetInfluences;
        
        if (dict && influences) {
          const jawOpenIndex = dict['jawOpen'];
          const mouthOpenIndex = dict['mouthOpen'];

          // DOĞAL HAREKET GÜNCELLEMESİ: 
          // Çarpanı düzelttik (1.1). Ağzın maksimum açılma kapasitesini 0.5 (yarım) ile sınırladık.
          // Artık bağırsan bile ağız o sırıtan korkutucu halini almayacak.
          const targetValue = Math.min(0.5, globalAudioLevel * 1.1); 

          // Akıcılığı artırıp titremeyi azalttık.
          if (jawOpenIndex !== undefined) {
            influences[jawOpenIndex] = THREE.MathUtils.lerp(influences[jawOpenIndex], targetValue, 0.45);
          }
          if (mouthOpenIndex !== undefined) {
            influences[mouthOpenIndex] = THREE.MathUtils.lerp(influences[mouthOpenIndex], targetValue, 0.45);
          }
        }
      });
    }
  });

  // HİZALAMA DÜZELTMESİ: İsteğin üzerine vücudu eskiye aldık.
  // Omuzlar ve göğüs zırhı kadraja dahil. Yere bakma rotasyonu kaldırıldı.
  return <primitive object={scene} position={[0, -1.71, 0]} />;
}

export default function App() {
  const [recording, setRecording] = useState<Audio.Recording | null>(null);

  async function startRecording() {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') return;
      
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        playThroughEarpieceAndroid: false,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
        (status) => {
          if (status.isRecording && status.metering !== undefined) {
            const db = status.metering;
            // Sessizlik tabanını Android mikrofonları için optimize ettik.
            if (db < -60) {
              globalAudioLevel = 0; 
            } else {
              globalAudioLevel = (db + 60) / 60; 
            }
          }
        },
        50 
      );
      
      setRecording(recording);
    } catch (err) {
      console.error('Mikrofon hatası:', err);
    }
  }

  async function stopRecording() {
    if (recording) {
      await recording.stopAndUnloadAsync();
      setRecording(null);
      globalAudioLevel = 0; 
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      
      {/* 1. ÜST KISIM: 3D AVATAR PENCERESİ */}
      <View style={styles.avatarContainer}>
        <Canvas 
          // Kamerayı tekrar eskiye, yüze ve omuzlara odaklanan portre moduna çektik.
          camera={{ position: [0, 0, 0.75], fov: 35 }} 
          onCreated={(state) => {
            state.gl.setClearColor('#0a0a0a'); 
          }}
        >
          <ambientLight intensity={1.8} />
          <pointLight position={[1, 2, 2]} intensity={1.5} />
          <directionalLight position={[-1, 2, 1]} intensity={1.5} />
          
          <OrbitControls 
            target={[0, 0, 0]} 
            enablePan={false} 
            minDistance={0.5} 
            maxDistance={0.9} 
          />

          <React.Suspense fallback={null}>
            <AvatarModel />
          </React.Suspense>
        </Canvas>
      </View>

      {/* 2. ORTA KISIM: SKIA SES DALGASI YERİ */}
      <View style={styles.waveContainer}>
        <Text style={{color: '#4ade80', fontSize: 13, fontWeight: 'bold'}}>
          -- Skia Ses Dalgası Alanı --
        </Text>
      </View>

      {/* 3. ALT KISIM: ANTIGRAVITY CHAT ARAYÜZÜ */}
      <View style={styles.chatContainer}>
        <ScrollView style={styles.chatScroll}>
          <View style={styles.messageUser}>
            <Text style={styles.messageTextUser}>Final haftası görevlerini gösterir misin?</Text>
          </View>
          <View style={styles.messageAi}>
            <Text style={styles.messageTextAi}>Tabii, Forge döngüsünü ve WebRTC köprüsünü kurmamız gerekiyor. Hazır mısın?</Text>
          </View>
        </ScrollView>

        <View style={styles.controls}>
          <Button
            title={recording ? 'Konuşmayı Durdur' : 'Konuşmaya Başla'}
            onPress={recording ? stopRecording : startRecording}
            color={recording ? "#ef4444" : "#3b82f6"}
          />
        </View>
      </View>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  avatarContainer: {
    flex: 0.4,
    backgroundColor: '#0a0a0a',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
    overflow: 'hidden',
  },
  waveContainer: {
    height: 90,
    backgroundColor: '#0a0a0a',
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  chatContainer: {
    flex: 0.6,
    backgroundColor: '#000',
    paddingTop: 15,
  },
  chatScroll: {
    flex: 1,
    paddingHorizontal: 15,
  },
  messageUser: {
    alignSelf: 'flex-end',
    backgroundColor: '#3b82f6',
    padding: 12,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    marginBottom: 10,
    maxWidth: '80%',
  },
  messageAi: {
    alignSelf: 'flex-start',
    backgroundColor: '#1f2937',
    padding: 12,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    marginBottom: 10,
    maxWidth: '80%',
  },
  messageTextUser: {
    color: '#fff',
    fontSize: 15,
  },
  messageTextAi: {
    color: '#e5e7eb',
    fontSize: 15,
  },
  controls: {
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#000',
  },
});