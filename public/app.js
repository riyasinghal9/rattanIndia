class VoiceChat {
    constructor() {
        this.socket = null;
        this.mediaRecorder = null;
        this.audioStream = null;
        this.audioContext = null;
        this.isRecording = false;
        this.isSessionActive = false;
        this.audioChunks = [];
        
        // Audio response buffering
        this.audioResponseBuffer = [];
        this.isPlayingResponse = false;
        this.responseTimeout = null;
        
        // Text response buffering
        this.textResponseBuffer = [];
        this.textResponseTimeout = null;
        
        // Text-only mode
        this.textOnlyMode = false;
        
        this.initializeElements();
        this.initializeSocket();
        this.setupEventListeners();
        this.requestMicrophonePermission();
    }

    initializeElements() {
        // UI Elements
        this.statusIndicator = document.getElementById('statusIndicator');
        this.statusText = document.getElementById('statusText');
        this.audioVisualizer = document.getElementById('audioVisualizer');
        this.startBtn = document.getElementById('startBtn');
        this.interruptBtn = document.getElementById('interruptBtn');
        this.endBtn = document.getElementById('endBtn');
        this.textInput = document.getElementById('textInput');
        this.sendTextBtn = document.getElementById('sendTextBtn');
        this.textOnlyBtn = document.getElementById('textOnlyBtn');
        this.chatLog = document.getElementById('chatLog');
        this.audioPlayer = document.getElementById('audioPlayer');
    }

    initializeSocket() {
        this.socket = io();
        
        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.updateStatus('connected', 'Connected');
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.updateStatus('error', 'Disconnected');
            this.resetSession();
        });

        this.socket.on('session-started', () => {
            console.log('Session started');
            this.isSessionActive = true;
            this.updateStatus('connected', 'Session Active');
            this.updateButtons();
            this.addMessage('ai', '🎉 Voice chat is ready! I\'m Rev, your Revolt Motors assistant.');
            this.addMessage('ai', '💡 Try typing "Tell me about Revolt Motors" in the text box below, or click "Text-Only Mode" to test without voice.');
            
            if (!this.textOnlyMode) {
                this.startContinuousRecording();
            }
        });

        this.socket.on('session-ended', () => {
            console.log('Session ended');
            this.isSessionActive = false;
            this.resetSession();
            this.addMessage('ai', 'Session ended. Thank you for chatting with Rev!');
        });

        this.socket.on('audio-response', (data) => {
            console.log('Received audio response');
            this.bufferAudioResponse(data);
        });

        this.socket.on('text-response', (text) => {
            console.log('Received text response:', text);
            this.bufferTextResponse(text);
        });

        this.socket.on('error', (error) => {
            console.error('Socket error:', error);
            this.updateStatus('error', `Error: ${error.message}`);
            this.addMessage('ai', `Error: ${error.message}`);
        });
    }

    setupEventListeners() {
        this.startBtn.addEventListener('click', () => this.startSession());
        this.interruptBtn.addEventListener('click', () => this.interrupt());
        this.endBtn.addEventListener('click', () => this.endSession());
        this.sendTextBtn.addEventListener('click', () => this.sendText());
        this.textOnlyBtn.addEventListener('click', () => this.toggleTextOnlyMode());
        
        this.textInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendText();
            }
        });
    }

    async requestMicrophonePermission() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 16000
                } 
            });
            
            this.audioStream = stream;
            console.log('Microphone permission granted');
            
            // Initialize audio context
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            
        } catch (error) {
            console.error('Microphone permission denied:', error);
            this.updateStatus('error', 'Microphone access required');
            this.addMessage('ai', 'Please grant microphone permission to use voice chat.');
        }
    }

    updateStatus(type, text) {
        this.statusIndicator.className = `status-indicator ${type}`;
        this.statusText.textContent = text;
    }

    updateButtons() {
        const sessionActive = this.isSessionActive;
        
        this.startBtn.disabled = sessionActive;
        this.interruptBtn.disabled = !sessionActive || this.textOnlyMode;
        this.endBtn.disabled = !sessionActive;
        this.textInput.disabled = !sessionActive;
        this.sendTextBtn.disabled = !sessionActive;
        this.textOnlyBtn.disabled = !sessionActive;
        
        if (sessionActive && !this.textOnlyMode) {
            this.audioVisualizer.classList.add('active');
        } else {
            this.audioVisualizer.classList.remove('active');
        }
    }

    toggleTextOnlyMode() {
        this.textOnlyMode = !this.textOnlyMode;
        
        if (this.textOnlyMode) {
            this.textOnlyBtn.textContent = '🎤 Enable Voice Mode';
            this.addMessage('ai', '📝 Text-Only Mode: Type your questions and I\'ll respond with text only');
            this.updateStatus('connected', 'Text-Only Mode');
            
            // Stop voice detection
            if (this.microphone) {
                this.microphone.disconnect();
            }
        } else {
            this.textOnlyBtn.innerHTML = '<i class="fas fa-keyboard"></i> Text-Only Mode (Test)';
            this.addMessage('ai', '🎤 Voice Mode: Speak your questions and I\'ll respond with audio');
            this.updateStatus('connected', 'Voice Mode Active');
            
            // Restart voice detection
            if (this.isSessionActive) {
                this.setupVoiceActivityDetection();
            }
        }
        
        this.updateButtons();
    }

    async startSession() {
        try {
            if (!this.audioStream) {
                await this.requestMicrophonePermission();
            }
            
            if (!this.audioStream) {
                throw new Error('Microphone access required');
            }

            // Initialize audio context for playback (required for user interaction)
            try {
                if (!this.audioContext) {
                    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
                    console.log('Audio context initialized for playback');
                }
                
                if (this.audioContext.state === 'suspended') {
                    await this.audioContext.resume();
                    console.log('Audio context resumed');
                }
            } catch (audioError) {
                console.warn('Audio context initialization failed:', audioError);
                this.addMessage('ai', '⚠️ Audio playback may not work properly');
            }

            console.log('Starting session...');
            this.updateStatus('connecting', 'Connecting...');
            this.socket.emit('start-session');
            
        } catch (error) {
            console.error('Error starting session:', error);
            this.updateStatus('error', `Error: ${error.message}`);
        }
    }

    async startContinuousRecording() {
        if (!this.audioStream) return;

        try {
            console.log('Starting voice activity detection...');
            
            // Set up voice activity detection
            this.setupVoiceActivityDetection();
            
            this.addMessage('ai', '🎤 Voice detection active - speak clearly to chat');
            
        } catch (error) {
            console.error('Error starting recording:', error);
            this.addMessage('ai', 'Error starting recording: ' + error.message);
        }
    }

    setupVoiceActivityDetection() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        // Create audio analysis nodes
        this.analyser = this.audioContext.createAnalyser();
        this.microphone = this.audioContext.createMediaStreamSource(this.audioStream);
        
        this.analyser.fftSize = 256;
        this.analyser.minDecibels = -90;
        this.analyser.maxDecibels = -10;
        this.analyser.smoothingTimeConstant = 0.85;
        
        this.microphone.connect(this.analyser);
        
        this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        this.isSpeaking = false;
        this.speakingStartTime = 0;
        this.silenceStartTime = Date.now();
        
        // Start voice detection loop
        this.detectVoiceActivity();
    }

    detectVoiceActivity() {
        if (!this.isSessionActive) return;
        
        this.analyser.getByteFrequencyData(this.dataArray);
        
        // Calculate average volume
        let sum = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
            sum += this.dataArray[i];
        }
        const averageVolume = sum / this.dataArray.length;
        
        // Update visual volume indicator
        this.updateVolumeIndicator(averageVolume);
        
        // Don't record while AI is responding
        if (this.isPlayingResponse) {
            requestAnimationFrame(() => this.detectVoiceActivity());
            return;
        }
        
        // Voice activity threshold (adjust if needed)
        const VOICE_THRESHOLD = 15; // Lowered threshold to increase sensitivity
        const MIN_SPEAKING_TIME = 800; // Minimum 0.8 second of speech
        const MAX_SILENCE_TIME = 1200; // 1.2 seconds of silence stops recording
        
        const currentTime = Date.now();
        
        if (averageVolume > VOICE_THRESHOLD) {
            if (!this.isSpeaking) {
                console.log('🎙️ VOICE DETECTED - Starting recording... Volume:', averageVolume);
                this.isSpeaking = true;
                this.speakingStartTime = currentTime;
                this.startActualRecording();
                this.updateStatus('connected', 'Listening... 🎤');
            }
            this.silenceStartTime = currentTime;
        } else {
            // Debug low volume
            if (averageVolume > 5) { // Log any activity above background noise
                console.log('🔇 Low volume detected:', averageVolume, '(threshold:', VOICE_THRESHOLD, ')');
            }
            
            if (this.isSpeaking && (currentTime - this.silenceStartTime) > MAX_SILENCE_TIME) {
                const speakingDuration = currentTime - this.speakingStartTime;
                console.log('🎙️ SILENCE DETECTED - Duration spoke:', speakingDuration, 'ms');
                if (speakingDuration > MIN_SPEAKING_TIME) {
                    console.log('✅ PROCESSING VOICE INPUT - Sufficient duration');
                    this.stopActualRecording();
                    this.updateStatus('connected', 'Processing... ⏳');
                } else {
                    console.log('❌ VOICE TOO SHORT - Discarded');
                }
                this.isSpeaking = false;
            }
        }
        
        // Continue detection
        requestAnimationFrame(() => this.detectVoiceActivity());
    }

    updateVolumeIndicator(volume) {
        // Update the wave bars based on volume
        const waveBars = document.querySelectorAll('.wave-bar');
        const normalizedVolume = Math.min(volume / 50, 1); // Normalize to 0-1
        
        waveBars.forEach((bar, index) => {
            const shouldActivate = (index / waveBars.length) < normalizedVolume;
            if (shouldActivate) {
                bar.style.height = `${20 + (normalizedVolume * 30)}px`;
                bar.style.backgroundColor = volume > 25 ? '#28a745' : '#ffc107';
            } else {
                bar.style.height = '10px';
                bar.style.backgroundColor = '#667eea';
            }
        });
    }

    bufferAudioResponse(data) {
        console.log('Buffering audio chunk, length:', data.audio.length);
        this.audioResponseBuffer.push(data);
        
        // Clear existing timeout and set new one
        if (this.responseTimeout) {
            clearTimeout(this.responseTimeout);
        }
        
        // Wait 500ms after the last chunk to ensure we have all audio
        this.responseTimeout = setTimeout(() => {
            this.playBufferedAudioResponse();
        }, 500);
    }

    async playBufferedAudioResponse() {
        if (this.audioResponseBuffer.length === 0 || this.isPlayingResponse) {
            return;
        }

        console.log('Playing buffered audio response, chunks:', this.audioResponseBuffer.length);
        this.isPlayingResponse = true;
        this.addMessage('ai', '🔊 [AI Speaking - Complete Response]');

        try {
            // Combine all audio chunks
            const combinedAudio = this.combineAudioChunks(this.audioResponseBuffer);
            await this.playAudioResponse(combinedAudio);
        } catch (error) {
            console.error('Error playing buffered audio:', error);
            this.addMessage('ai', `❌ Audio playback error: ${error.message}`);
        } finally {
            this.audioResponseBuffer = [];
            this.isPlayingResponse = false;
            this.updateStatus('connected', 'Ready to listen 🎤');
        }
    }

    combineAudioChunks(chunks) {
        if (chunks.length === 1) {
            return chunks[0];
        }

        console.log('Combining', chunks.length, 'audio chunks');
        
        // Decode all chunks and combine them
        let combinedData = '';
        let mimeType = chunks[0].mimeType;
        
        for (const chunk of chunks) {
            combinedData += chunk.audio;
        }

        return {
            audio: combinedData,
            mimeType: mimeType
        };
    }

    bufferTextResponse(text) {
        console.log('Buffering text fragment:', text);
        this.textResponseBuffer.push(text);
        
        // Clear existing timeout and set new one
        if (this.textResponseTimeout) {
            clearTimeout(this.textResponseTimeout);
        }
        
        // Wait 1 second after the last fragment to ensure we have all text
        this.textResponseTimeout = setTimeout(() => {
            this.displayBufferedTextResponse();
        }, 1000);
    }

    displayBufferedTextResponse() {
        if (this.textResponseBuffer.length === 0) {
            return;
        }

        console.log('Displaying buffered text response, fragments:', this.textResponseBuffer.length);
        
        // Combine all text fragments
        const fullResponse = this.textResponseBuffer.join('');
        console.log('Full combined response:', fullResponse);
        
        // Display the complete response
        this.addMessage('ai', fullResponse);
        
        // Clear the buffer
        this.textResponseBuffer = [];
    }

    startActualRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
            ? 'audio/webm;codecs=opus' 
            : 'audio/webm';
        
        this.mediaRecorder = new MediaRecorder(this.audioStream, { mimeType });
        this.audioChunks = [];

        this.mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                this.audioChunks.push(event.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            if (this.audioChunks.length > 0) {
                const audioBlob = new Blob(this.audioChunks, { type: mimeType });
                this.processAudioBlob(audioBlob);
            }
        };

        this.mediaRecorder.start();
    }

    stopActualRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
        }
        this.updateStatus('connected', 'Session Active');
    }

    // Removed setupRecorderEvents - now using voice activity detection

    async processAudioBlob(audioBlob) {
        try {
            console.log('🎵 PROCESSING VOICE INPUT - Size:', audioBlob.size, 'bytes, Type:', audioBlob.type);
            console.log('🎵 Session active:', this.isSessionActive);
            
            if (audioBlob.size === 0) {
                console.error('❌ EMPTY AUDIO BLOB - No voice data captured');
                this.addMessage('system', 'No voice input detected. Try speaking louder or check microphone.');
                return;
            }

            // Convert blob to base64
            const arrayBuffer = await audioBlob.arrayBuffer();
            console.log('🎵 Audio buffer size:', arrayBuffer.byteLength);
            
            if (arrayBuffer.byteLength === 0) {
                console.error('❌ EMPTY AUDIO BUFFER');
                return;
            }

            const base64Audio = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
            console.log('🎵 BASE64 CONVERSION - Length:', base64Audio.length);
            console.log('🎵 Base64 sample (first 50 chars):', base64Audio.substring(0, 50));
            
            // Send to server with audio format info
            if (this.isSessionActive) {
                console.log('📡 SENDING VOICE DATA TO SERVER...');
                this.addMessage('user', `🗣️ [Voice Message - ${(audioBlob.size/1024).toFixed(1)}KB]`);
                
                const audioPacket = {
                    audio: base64Audio,
                    mimeType: audioBlob.type
                };
                
                console.log('📡 Audio packet details:', {
                    audioLength: base64Audio.length,
                    mimeType: audioPacket.mimeType,
                    originalSize: audioBlob.size
                });
                
                this.socket.emit('audio-input', audioPacket);
                console.log('✅ AUDIO SENT TO SERVER');
            } else {
                console.error('❌ SESSION NOT ACTIVE - Cannot send audio');
            }
        } catch (error) {
            console.error('❌ ERROR PROCESSING AUDIO:', error);
            this.addMessage('ai', 'Error processing audio: ' + error.message);
        }
    }

    async playAudioResponse(audioData) {
        try {
            console.log('Playing audio response, mime type:', audioData.mimeType);
            
            // Decode base64 audio
            const binaryString = atob(audioData.audio);
            const arrayBuffer = new ArrayBuffer(binaryString.length);
            const uint8Array = new Uint8Array(arrayBuffer);
            
            for (let i = 0; i < binaryString.length; i++) {
                uint8Array[i] = binaryString.charCodeAt(i);
            }

            // For PCM audio, we need to use Web Audio API
            if (audioData.mimeType && audioData.mimeType.includes('pcm')) {
                await this.playPCMAudio(arrayBuffer, audioData.mimeType);
            } else {
                // For other audio formats, use regular audio element
                const audioBlob = new Blob([arrayBuffer], { type: audioData.mimeType || 'audio/wav' });
                const audioUrl = URL.createObjectURL(audioBlob);
                
                this.audioPlayer.src = audioUrl;
                this.audioPlayer.play().catch(console.error);
                
                // Clean up URL after playing
                this.audioPlayer.onended = () => {
                    URL.revokeObjectURL(audioUrl);
                };
            }
            
        } catch (error) {
            console.error('Error playing audio response:', error);
        }
    }

    async playPCMAudio(arrayBuffer, mimeType) {
        try {
            console.log('Starting PCM audio playback...');
            
            if (!this.audioContext) {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
                console.log('Created new AudioContext');
            }

            // Resume audio context if it's suspended (required for user interaction)
            if (this.audioContext.state === 'suspended') {
                console.log('Resuming suspended audio context...');
                await this.audioContext.resume();
            }

            // Extract sample rate from mime type (e.g., "audio/pcm;rate=24000")
            const rateMatch = mimeType.match(/rate=(\d+)/);
            const sampleRate = rateMatch ? parseInt(rateMatch[1]) : 24000;
            
            console.log('PCM audio details:', {
                sampleRate,
                bufferSize: arrayBuffer.byteLength,
                audioContextState: this.audioContext.state
            });

            // Convert ArrayBuffer to Int16Array (assuming 16-bit PCM)
            const int16Array = new Int16Array(arrayBuffer);
            console.log('Converted to Int16Array, length:', int16Array.length);
            
            // Create AudioBuffer with proper sample rate resampling
            const targetSampleRate = this.audioContext.sampleRate;
            const audioBuffer = this.audioContext.createBuffer(1, int16Array.length, sampleRate);
            const channelData = audioBuffer.getChannelData(0);
            
            // Convert int16 to float32 with better scaling and apply volume boost
            const volumeBoost = 2.0; // Increase volume
            for (let i = 0; i < int16Array.length; i++) {
                channelData[i] = (int16Array[i] / 32768) * volumeBoost;
                // Clamp to prevent distortion
                if (channelData[i] > 1) channelData[i] = 1;
                if (channelData[i] < -1) channelData[i] = -1;
            }
            
            console.log('AudioBuffer created, duration:', audioBuffer.duration, 'seconds');
            
            // Create audio processing chain for better quality
            const source = this.audioContext.createBufferSource();
            const gainNode = this.audioContext.createGain();
            
            source.buffer = audioBuffer;
            source.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            
            // Set gain for better audibility
            gainNode.gain.value = 1.5;
            
            source.onended = () => {
                console.log('PCM audio playback finished');
                this.addMessage('ai', '✅ [Audio Response Complete]');
                this.updateStatus('connected', 'Ready to listen 🎤');
            };
            
            source.start();
            console.log('PCM audio playback started successfully');
            this.addMessage('ai', '🔊 [AI Speaking - Volume Boosted]');
            
        } catch (error) {
            console.error('Error playing PCM audio:', error);
            this.addMessage('ai', `❌ Audio playback error: ${error.message}`);
            
            // Try fallback method
            await this.tryFallbackAudioPlayback(arrayBuffer);
        }
    }

    async tryFallbackAudioPlayback(arrayBuffer) {
        try {
            console.log('Trying fallback audio playback...');
            
            // Convert to WAV format for better compatibility
            const wavBlob = this.convertToWav(arrayBuffer, 24000);
            const audioUrl = URL.createObjectURL(wavBlob);
            
            this.audioPlayer.src = audioUrl;
            this.audioPlayer.play().then(() => {
                console.log('Fallback audio playback started');
                this.addMessage('ai', '🔊 [Fallback Audio Playing]');
            }).catch(error => {
                console.error('Fallback audio also failed:', error);
                this.addMessage('ai', `❌ All audio playback methods failed: ${error.message}`);
            });
            
            this.audioPlayer.onended = () => {
                URL.revokeObjectURL(audioUrl);
            };
            
        } catch (error) {
            console.error('Fallback audio method failed:', error);
        }
    }

    convertToWav(arrayBuffer, sampleRate) {
        const int16Array = new Int16Array(arrayBuffer);
        const wavBuffer = new ArrayBuffer(44 + int16Array.length * 2);
        const view = new DataView(wavBuffer);
        
        // WAV header
        const writeString = (offset, string) => {
            for (let i = 0; i < string.length; i++) {
                view.setUint8(offset + i, string.charCodeAt(i));
            }
        };
        
        writeString(0, 'RIFF');
        view.setUint32(4, 36 + int16Array.length * 2, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeString(36, 'data');
        view.setUint32(40, int16Array.length * 2, true);
        
        // Copy audio data
        const samples = new Int16Array(wavBuffer, 44);
        samples.set(int16Array);
        
        return new Blob([wavBuffer], { type: 'audio/wav' });
    }

    interrupt() {
        console.log('Interrupting...');
        this.socket.emit('interrupt');
        
        // Stop audio playback
        if (this.audioPlayer) {
            this.audioPlayer.pause();
            this.audioPlayer.currentTime = 0;
        }
        
        this.addMessage('user', '[Interrupted]');
    }

    sendText() {
        const text = this.textInput.value.trim();
        if (!text || !this.isSessionActive) return;

        console.log('Sending text:', text);
        this.socket.emit('text-input', text);
        this.addMessage('user', text);
        this.textInput.value = '';
    }

    endSession() {
        console.log('Ending session...');
        this.socket.emit('end-session');
        this.resetSession();
    }

    resetSession() {
        this.isSessionActive = false;
        this.isRecording = false;
        this.isSpeaking = false;
        
        // Stop recording
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        
        // Disconnect voice detection
        if (this.microphone) {
            this.microphone.disconnect();
            this.microphone = null;
        }
        
        if (this.analyser) {
            this.analyser = null;
        }
        
        // Clear recording interval
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
            this.recordingInterval = null;
        }
        
        // Clear text response buffer
        if (this.textResponseTimeout) {
            clearTimeout(this.textResponseTimeout);
            this.textResponseTimeout = null;
        }
        this.textResponseBuffer = [];
        
        // Stop audio playback
        if (this.audioPlayer) {
            this.audioPlayer.pause();
            this.audioPlayer.currentTime = 0;
        }
        
        // Reset volume indicator
        const waveBars = document.querySelectorAll('.wave-bar');
        waveBars.forEach(bar => {
            bar.style.height = '10px';
            bar.style.backgroundColor = '#667eea';
        });
        
        this.updateButtons();
        this.updateStatus('connected', 'Connected');
    }

    addMessage(sender, content) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `chat-message ${sender}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.textContent = content;
        messageDiv.appendChild(contentDiv);
        
        const timestamp = document.createElement('div');
        timestamp.className = 'timestamp';
        timestamp.textContent = new Date().toLocaleTimeString();
        messageDiv.appendChild(timestamp);
        
        // Remove welcome message if it exists
        const welcomeMessage = this.chatLog.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }
        
        this.chatLog.appendChild(messageDiv);
        this.chatLog.scrollTop = this.chatLog.scrollHeight;
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('Initializing Voice Chat Application...');
    
    // Global error handling
    window.addEventListener('error', (event) => {
        console.error('Global error:', event.error);
        const app = window.voiceChatApp;
        if (app && app.addMessage) {
            app.addMessage('ai', `❌ Error: ${event.error.message}`);
        }
    });
    
    window.addEventListener('unhandledrejection', (event) => {
        console.error('Unhandled promise rejection:', event.reason);
        const app = window.voiceChatApp;
        if (app && app.addMessage) {
            app.addMessage('ai', `❌ Promise error: ${event.reason}`);
        }
    });
    
    // Create and store app instance globally for error handling
    window.voiceChatApp = new VoiceChat();
}); 