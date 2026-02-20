/**
 * LemonSlice WebRTC Peer Connection Handler
 * Manages real-time video/audio streaming from LemonSlice avatar engine
 * 
 * Handles:
 * - SDP offer/answer exchange for WebRTC peer connection
 * - ICE candidate collection and exchange
 * - Media stream attachment to video element
 * - Connection state monitoring
 * - Graceful disconnection
 */

export interface WebRTCConfig {
  videoElement: HTMLVideoElement | null;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onError?: (error: Error) => void;
  iceServers?: RTCIceServer[];
}

export class LemonSliceWebRTC {
  private peerConnection: RTCPeerConnection | null = null;
  private config: WebRTCConfig;
  private localDescription: RTCSessionDescription | null = null;
  private remoteDescription: RTCSessionDescription | null = null;
  private isConnecting = false;
  private iceCandidateCache: RTCIceCandidate[] = [];

  constructor(config: WebRTCConfig) {
    this.config = config;
  }

  /**
   * Initialize WebRTC peer connection with SDP offer from server
   * Returns local SDP answer for server
   */
  async handleOffer(offer: string): Promise<string> {
    try {
      if (this.isConnecting) {
        throw new Error('already_connecting');
      }

      this.isConnecting = true;

      // Create peer connection
      this.peerConnection = new RTCPeerConnection({
        iceServers: this.config.iceServers || [
          { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
        ],
      });

      // Handle remote media stream
      this.peerConnection.ontrack = (event: RTCTrackEvent) => {
        console.log('Received remote track:', event.track.kind);
        if (event.streams && event.streams[0] && this.config.videoElement) {
          this.config.videoElement.srcObject = event.streams[0];
        }
      };

      // Handle connection state changes
      this.peerConnection.onconnectionstatechange = () => {
        if (this.peerConnection) {
          const state = this.peerConnection.connectionState;
          console.log('WebRTC connection state:', state);
          this.config.onConnectionStateChange?.(state);

          if (state === 'failed') {
            this.config.onError?.(new Error('WebRTC connection failed'));
          }

          if (state === 'disconnected' || state === 'closed') {
            this.isConnecting = false;
          }
        }
      };

      // Handle ICE candidates
      this.peerConnection.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
        if (event.candidate) {
          console.log('ICE candidate:', event.candidate);
          // In a real implementation, would send to server immediately
          // For now, cache and send with answer
          this.iceCandidateCache.push(event.candidate);
        }
      };

      // Set remote description (offer from server)
      const remoteOffer = new RTCSessionDescription({
        type: 'offer',
        sdp: offer,
      });

      await this.peerConnection.setRemoteDescription(remoteOffer);
      this.remoteDescription = remoteOffer;

      // Create and set local answer
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);
      this.localDescription = answer;

      // Wait a bit for ICE candidates to be collected
      await this.waitForIceCandidates(1000);

      console.log('WebRTC answer created successfully');
      return answer.sdp;
    } catch (error) {
      this.isConnecting = false;
      const errorMsg = error instanceof Error ? error.message : String(error);
      const err = new Error(`Failed to create WebRTC answer: ${errorMsg}`);
      this.config.onError?.(err);
      throw err;
    }
  }

  /**
   * Wait for ICE candidates to be collected (with timeout)
   */
  private waitForIceCandidates(timeout: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.iceCandidateCache.length > 0) {
        resolve();
        return;
      }

      const timer = setTimeout(() => {
        resolve(); // Timeout, continue anyway
      }, timeout);

      const originalOnIceCandidate = this.peerConnection?.onicecandidate;
      if (this.peerConnection) {
        this.peerConnection.onicecandidate = (event) => {
          originalOnIceCandidate?.(event);
          if (event.candidate === null) {
            // Gathering complete
            clearTimeout(timer);
            resolve();
          }
        };
      }
    });
  }

  /**
   * Check if connected and ready for interaction
   */
  isConnected(): boolean {
    return (
      this.peerConnection !== null &&
      (this.peerConnection.connectionState === 'connected' ||
        this.peerConnection.connectionState === 'connecting')
    );
  }

  /**
   * Get connection statistics
   */
  async getStats(): Promise<RTCStatsReport | null> {
    if (!this.peerConnection) return null;
    try {
      return await this.peerConnection.getStats();
    } catch (error) {
      console.error('Failed to get WebRTC stats:', error);
      return null;
    }
  }

  /**
   * Close peer connection gracefully
   */
  async close(): Promise<void> {
    try {
      if (this.peerConnection) {
        // Close all senders
        this.peerConnection.getSenders().forEach((sender) => {
          if (sender.track) {
            sender.track.stop();
          }
        });

        // Close peer connection
        this.peerConnection.close();
        this.peerConnection = null;
      }

      // Stop video playback
      if (this.config.videoElement) {
        this.config.videoElement.srcObject = null;
      }

      this.isConnecting = false;
      console.log('WebRTC connection closed');
    } catch (error) {
      console.error('Error closing WebRTC connection:', error);
    }
  }

  /**
   * Get connection state for debugging
   */
  getConnectionState(): {
    isConnected: boolean;
    state: RTCPeerConnectionState | null;
    connectionState: RTCIceConnectionState | null;
  } {
    return {
      isConnected: this.isConnected(),
      state: this.peerConnection?.connectionState || null,
      connectionState: this.peerConnection?.iceConnectionState || null,
    };
  }
}
