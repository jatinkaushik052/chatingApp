import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { PrimengModule } from '../../primeng.module';
import { ChatService } from '../../services/chat-service';
import { EncryptionService } from '../../services/encryption-service';

@Component({
  selector: 'app-chat-window',
  standalone: true,
  imports: [PrimengModule, CommonModule, FormsModule],
  templateUrl: './chat-window.html',
  styleUrl: './chat-window.scss',
})
export class ChatWindow implements OnInit, OnDestroy {

  // ===== CHAT =====
  selectedChat: any;
  messages: any[] = [];
  messageText = '';
  loggedInUser!: number;

  // ===== CALL =====
  peerConnection!: RTCPeerConnection;
  localStream!: MediaStream;
  remoteStream!: MediaStream;

  incomingCallVisible = false;
  incomingCallerId!: number;

  callActive = false;
  isAudioCallActive = false;
  currentCallUserId!: number;

  callStatus = 'Calling…';
  isMuted = false;

  private sub = new Subscription();

  constructor(
    public chatService: ChatService,
    private encryption: EncryptionService,
    private cdf: ChangeDetectorRef
  ) {}

  // =====================================================
  // INIT
  // =====================================================
  ngOnInit(): void {
    this.loggedInUser = this.getUserIdFromToken()!;
    this.chatService.connect();

    // ===== SELECT CHAT =====
    this.sub.add(
      this.chatService.selectedChat$.subscribe(async chat => {
        if (!chat) return;
        this.selectedChat = chat;
        await this.chatService.loadHistory(chat.id);
        this.cdf.markForCheck();
      })
    );

    // ===== MESSAGES =====
    this.sub.add(
      this.chatService.messages$.subscribe(msgs => {
        this.messages = msgs;
        this.cdf.markForCheck();
        setTimeout(() => this.scrollToBottom(), 0);
      })
    );

    // ===== CALL SIGNALS =====
    this.listenCallSignals();
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
    this.closePeer();
  }

  // =====================================================
  // CHAT
  // =====================================================
  async sendMessage() {
    if (!this.messageText.trim() || !this.selectedChat) return;

    const text = this.messageText;
    this.messageText = '';

    const encrypted = await this.encryption.encrypt(text);

    await this.chatService.sendMessage(
      this.selectedChat.id,
      encrypted
    );
  }

  scrollToBottom() {
    const el = document.querySelector('.chat-body');
    if (el) el.scrollTop = el.scrollHeight;
  }

  // =====================================================
  // CALL FLOW
  // =====================================================
  startAudioCall() {
    this.currentCallUserId = this.selectedChat.id;
    this.isAudioCallActive = true;
    this.callStatus = 'Calling…';
    this.chatService.callUser(this.currentCallUserId);
  }

  async acceptCall() {
    this.incomingCallVisible = false;
    this.callActive = true;
    this.isAudioCallActive = true;

    this.initPeerConnection(this.incomingCallerId);
    await this.startLocalAudio();

    this.chatService.acceptCall(this.incomingCallerId);
  }

  rejectCall() {
    this.chatService.rejectCall(this.incomingCallerId);
    this.incomingCallVisible = false;
  }

  endCall() {
    this.chatService.endCall(this.currentCallUserId);
    this.closePeer();
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.localStream?.getAudioTracks().forEach(t => {
      t.enabled = !this.isMuted;
    });
  }

  // =====================================================
  // WEBRTC
  // =====================================================
  initPeerConnection(otherUserId: number) {
    this.currentCallUserId = otherUserId;

    this.peerConnection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    this.peerConnection.onicecandidate = e => {
      if (e.candidate) {
        this.chatService.sendIceCandidate(
          otherUserId,
          JSON.stringify(e.candidate)
        );
      }
    };

    this.peerConnection.ontrack = e => {
      this.remoteStream = e.streams[0];
      const audio = document.getElementById('remoteAudio') as HTMLAudioElement;
      if (audio) {
        audio.srcObject = this.remoteStream;
        audio.play();
      }
    };
  }

  async startLocalAudio() {
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false
    });

    this.localStream.getTracks().forEach(track =>
      this.peerConnection.addTrack(track, this.localStream)
    );
  }

  closePeer() {
    this.peerConnection?.close();
    this.localStream?.getTracks().forEach(t => t.stop());

    this.callActive = false;
    this.isAudioCallActive = false;
    this.callStatus = '';
  }

  // =====================================================
  // SIGNALR LISTENERS
  // =====================================================
  private listenCallSignals() {

    this.sub.add(
      this.chatService.incomingCall$.subscribe(callerId => {
        if (!callerId) return;
        this.incomingCallerId = callerId;
        this.incomingCallVisible = true;
      })
    );

    this.sub.add(
      this.chatService.callAccepted$.subscribe(async receiverId => {
        if (!receiverId) return;

        this.callActive = true;
        this.initPeerConnection(receiverId);
        await this.startLocalAudio();

        const offer = await this.peerConnection.createOffer();
        await this.peerConnection.setLocalDescription(offer);

        this.chatService.sendOffer(
          receiverId,
          JSON.stringify(offer)
        );
      })
    );

    this.sub.add(
      this.chatService.receiveOffer$.subscribe(async data => {
        if (!data) return;

        await this.peerConnection.setRemoteDescription(
          JSON.parse(data.offer)
        );

        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);

        this.chatService.sendAnswer(
          data.senderId,
          JSON.stringify(answer)
        );
      })
    );

    this.sub.add(
      this.chatService.receiveAnswer$.subscribe(async data => {
        if (!data) return;
        await this.peerConnection.setRemoteDescription(
          JSON.parse(data.answer)
        );
      })
    );

    this.sub.add(
      this.chatService.receiveIceCandidate$.subscribe(async data => {
        if (!data) return;
        await this.peerConnection.addIceCandidate(
          JSON.parse(data.candidate)
        );
      })
    );

    this.sub.add(
      this.chatService.callEnded$.subscribe(() => {
        this.closePeer();
      })
    );

    this.sub.add(
      this.chatService.callRejected$.subscribe(() => {
        alert('❌ Call rejected');
        this.closePeer();
      })
    );
  }

  // =====================================================
  // AUTH
  // =====================================================
  private getUserIdFromToken(): number | null {
    const token = localStorage.getItem('token');
    if (!token) return null;

    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return Number(
        payload[
          'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'
        ]
      );
    } catch {
      return null;
    }
  }
}