const { EventEmitter } = require('events');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

class GeminiLiveService extends EventEmitter {
  constructor() {
    super();
    this.apiKey = process.env.GEMINI_API_KEY;
    this.model = process.env.GEMINI_MODEL || 'gemini-2.0-flash-exp';
    this.ws = null;
    this.sessionActive = false;
    this.systemInstructions = this.getRevoltSystemInstructions();
    
    console.log('GeminiLiveService initialized with model:', this.model);
    console.log('API Key length:', this.apiKey ? this.apiKey.length : 'Not found');
  }

  getRevoltSystemInstructions() {
    return `You are Rev, the AI assistant for Revolt Motors. Always respond enthusiastically about Revolt Motors electric motorcycles, the RV400, and sustainable transportation. Keep responses short and conversational for voice chat.`;
  }

  async startSession() {
    try {
      if (this.sessionActive) {
        throw new Error('Session already active');
      }

      if (!this.apiKey) {
        throw new Error('Gemini API key not found. Please set GEMINI_API_KEY in your environment variables.');
      }

      const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;
      console.log('Connecting to WebSocket URL:', url.replace(this.apiKey, 'API_KEY_HIDDEN'));
      
      this.ws = new WebSocket(url);
      
      return new Promise((resolve, reject) => {
        this.ws.on('open', () => {
          console.log('Connected to Gemini Live API');
          this.sessionActive = true;
          
          // Send initial setup message
          this.sendSetupMessage();
          resolve();
        });

        this.ws.on('message', (data) => {
          this.handleMessage(data);
        });

        this.ws.on('error', (error) => {
          console.error('WebSocket error:', error);
          this.sessionActive = false;
          this.emit('error', error);
          reject(error);
        });

        this.ws.on('close', (code, reason) => {
          console.log('Disconnected from Gemini Live API. Code:', code, 'Reason:', reason.toString());
          this.sessionActive = false;
          this.emit('session-ended');
        });
      });
    } catch (error) {
      console.error('Error starting session:', error);
      throw error;
    }
  }

  sendSetupMessage() {
    const setupMessage = {
      setup: {
        model: `models/${this.model}`,
        generation_config: {
          response_modalities: ["TEXT"]
        },
        system_instruction: {
          parts: [{
            text: this.systemInstructions
          }]
        }
      }
    };

    console.log('Sending stable TEXT-only setup message:', JSON.stringify(setupMessage, null, 2));
    this.sendMessage(setupMessage);
  }

  sendMessage(message) {
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.log('Sending message to Gemini:', message.setup ? 'SETUP' : 'CLIENT_CONTENT');
        this.ws.send(JSON.stringify(message));
      } else {
        console.error('WebSocket not open. State:', this.ws ? this.ws.readyState : 'null');
        throw new Error('WebSocket not connected');
      }
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  async sendAudio(audioData) {
    try {
      console.log('🔊 GEMINI SERVICE - sendAudio called');
      console.log('🔊 Session active:', this.sessionActive);
      
      if (!this.sessionActive) {
        throw new Error('Session not active');
      }

      let base64Audio, mimeType;
      
      console.log('🔊 Processing audio data type:', typeof audioData);
      
      // Handle different input formats
      if (typeof audioData === 'object' && audioData.audio) {
        base64Audio = audioData.audio;
        mimeType = audioData.mimeType || 'audio/webm';
        console.log('🔊 Object format - MIME:', mimeType, 'size:', base64Audio.length);
      } else {
        base64Audio = Buffer.isBuffer(audioData) 
          ? audioData.toString('base64')
          : audioData;
        mimeType = 'audio/webm';
        console.log('🔊 Raw format - defaulting to webm, size:', base64Audio?.length || 'NULL');
      }

      if (!base64Audio) {
        console.error('❌ NO BASE64 AUDIO DATA AFTER PROCESSING');
        return;
      }

      // Gemini Live expects specific audio formats
      // Let's try sending as audio/wav which is more compatible
      const geminiMimeType = 'audio/wav';
      
      const message = {
        client_content: {
          turns: [{
            role: "user",
            parts: [{
              inline_data: {
                mime_type: geminiMimeType,
                data: base64Audio
              }
            }]
          }],
          turn_complete: true
        }
      };

      console.log('📤 SENDING TO GEMINI WebSocket - Original:', mimeType, '→ Gemini:', geminiMimeType);
      console.log('📤 Message preview:', JSON.stringify({
        client_content: {
          turns: [{ 
            role: "user", 
            parts: [{ inline_data: { mime_type: geminiMimeType, data: `[${base64Audio.length} bytes]` } }] 
          }],
          turn_complete: true
        }
      }, null, 2));
      
      this.sendMessage(message);
      console.log('✅ MESSAGE SENT TO GEMINI');
    } catch (error) {
      console.error('❌ GEMINI SERVICE ERROR:', error);
      this.emit('error', error);
    }
  }

  async sendText(text) {
    try {
      if (!this.sessionActive) {
        throw new Error('Session not active');
      }

      const message = {
        client_content: {
          turns: [{
            role: "user",
            parts: [{
              text: text
            }]
          }],
          turn_complete: true
        }
      };

      this.sendMessage(message);
    } catch (error) {
      console.error('Error sending text:', error);
      this.emit('error', error);
    }
  }

  async interrupt() {
    try {
      if (!this.sessionActive) {
        return;
      }

      const message = {
        client_content: {
          turns: [],
          turn_complete: false
        }
      };

      this.sendMessage(message);
    } catch (error) {
      console.error('Error sending interrupt:', error);
      this.emit('error', error);
    }
  }

  handleMessage(data) {
    try {
      const message = JSON.parse(data.toString());
      console.log('Received message from Gemini:', JSON.stringify(message, null, 2));
      
      if (message.setup_complete) {
        console.log('Gemini Live setup complete');
        return;
      }

      // Handle both camelCase and snake_case field names
      const serverContent = message.server_content || message.serverContent;
      if (serverContent) {
        const content = serverContent;
        console.log('Server content received:', JSON.stringify(content, null, 2));
        
        // Handle both camelCase and snake_case field names
        const modelTurn = content.model_turn || content.modelTurn;
        if (modelTurn) {
          const turn = modelTurn;
          console.log('Model turn received:', JSON.stringify(turn, null, 2));
          
          // Handle audio response
          if (turn.parts) {
            for (const part of turn.parts) {
              // Handle both camelCase and snake_case
              const inlineData = part.inline_data || part.inlineData;
              const mimeType = inlineData?.mime_type || inlineData?.mimeType;
              
              console.log('Processing part:', inlineData ? `audio data (${mimeType})` : part.text ? 'text data' : 'unknown');
              
              if (inlineData && mimeType && mimeType.includes('audio')) {
                console.log('Emitting audio response, data length:', inlineData.data.length, 'mime:', mimeType);
                this.emit('audio-response', {
                  audio: inlineData.data,
                  mimeType: mimeType
                });
              }
              
              if (part.text) {
                console.log('Emitting text response:', part.text);
                this.emit('text-response', part.text);
              }
            }
          }
        }
        
        if (content.turn_complete || content.turnComplete) {
          console.log('Turn complete');
        }
        
        if (content.generation_complete || content.generationComplete) {
          console.log('Generation complete');
        }
      }

      if (message.error) {
        console.error('Gemini API error:', message.error);
        this.emit('error', new Error(message.error.message || 'Unknown API error'));
      }

    } catch (error) {
      console.error('Error parsing message:', error, 'Raw data:', data.toString());
      this.emit('error', error);
    }
  }

  async endSession() {
    try {
      if (this.ws && this.sessionActive) {
        this.ws.close();
      }
      this.sessionActive = false;
    } catch (error) {
      console.error('Error ending session:', error);
    }
  }

  isSessionActive() {
    return this.sessionActive;
  }
}

module.exports = GeminiLiveService; 