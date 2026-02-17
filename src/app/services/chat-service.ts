import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, OnDestroy } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { BehaviorSubject } from 'rxjs';
import { EncryptionService } from './encryption-service';

@Injectable({
  providedIn: 'root',
})
export class ChatService implements OnDestroy {

  private hub!: signalR.HubConnection;
  private heartbeatInterval: any;
  private historyLoaded = false;

  // ================= CALL SIGNALS =================
  incomingCall$ = new BehaviorSubject<number | null>(null);
  callAccepted$ = new BehaviorSubject<number | null>(null);
  callEnded$ = new BehaviorSubject<number | null>(null);
  callRejected$ = new BehaviorSubject<number | null>(null);

  receiveOffer$ = new BehaviorSubject<any>(null);
  receiveAnswer$ = new BehaviorSubject<any>(null);
  receiveIceCandidate$ = new BehaviorSubject<any>(null);

  // ================= CHAT STATE =================
  private selectedChatSubject = new BehaviorSubject<any>(null);
  selectedChat$ = this.selectedChatSubject.asObservable();

  private messagesSubject = new BehaviorSubject<any[]>([]);
  messages$ = this.messagesSubject.asObservable();

  private onlineUsersSubject = new BehaviorSubject<Set<string>>(new Set());
  onlineUsers$ = this.onlineUsersSubject.asObservable();

  private lastSeenSubject = new BehaviorSubject<Record<string, string>>({});
  lastSeen$ = this.lastSeenSubject.asObservable();

  // ================= LOCAL =================
  private messages: any[] = [];
  private currentChatUserId!: number;
  private myUserId!: string;

  constructor(
    private http: HttpClient,
    private zone: NgZone,
    private encryption: EncryptionService
  ) {}

  // =================================================
  // INIT
  // =================================================
  connect() {
    if (this.hub) return;

    this.myUserId = this.getUserIdFromToken();

    this.hub = new signalR.HubConnectionBuilder()
      .withUrl('http://34.70.68.104:5000/chatHub', {
        accessTokenFactory: () => localStorage.getItem('token') || '',
      })
      .withAutomaticReconnect()
      .build();

    this.registerHubEvents();

    this.hub.start().then(() => {
      console.log('✅ SignalR connected');
      this.startHeartbeat();
      this.hub.invoke('GetOnlineUsers');
    });
  }

  // =================================================
  // HUB EVENTS (SINGLE TIME ONLY)
  // =================================================
  private registerHubEvents() {

    // -------- MESSAGE --------
    this.hub.on('ReceiveMessage', async (senderId: number, receiverId: number, message: string) => {
      const decrypted = await this.encryption.decrypt(message);

      this.zone.run(() => {
        if (!this.historyLoaded) return;

        if (
          senderId !== this.currentChatUserId &&
          receiverId !== this.currentChatUserId
        ) return;

        this.messages = [...this.messages, { senderId, receiverId, message: decrypted }];
        this.messagesSubject.next([...this.messages]);
      });
    });

    // -------- ONLINE --------
    this.hub.on('OnlineUsers', (users: string[]) => {
      this.zone.run(() =>
        this.onlineUsersSubject.next(new Set(users.map(String)))
      );
    });

    this.hub.on('UserOnline', (userId: string) => {
      this.zone.run(() => {
        const set = new Set(this.onlineUsersSubject.value);
        set.add(String(userId));
        this.onlineUsersSubject.next(set);
      });
    });

    this.hub.on('UserOffline', (userId: string, lastSeen: string) => {
      this.zone.run(() => {
        const set = new Set(this.onlineUsersSubject.value);
        set.delete(String(userId));
        this.onlineUsersSubject.next(set);

        this.lastSeenSubject.next({
          ...this.lastSeenSubject.value,
          [userId]: lastSeen,
        });
      });
    });

    // -------- CALL --------
    this.hub.on('IncomingCall', (callerId: number) =>
      this.zone.run(() => this.incomingCall$.next(callerId))
    );

    this.hub.on('CallAccepted', (receiverId: number) =>
      this.zone.run(() => this.callAccepted$.next(receiverId))
    );

    this.hub.on('CallEnded', (userId: number) =>
      this.zone.run(() => this.callEnded$.next(userId))
    );

    this.hub.on('CallRejected', (receiverId: number) =>
      this.zone.run(() => this.callRejected$.next(receiverId))
    );

    // -------- WEBRTC --------
    this.hub.on('ReceiveOffer', (senderId: number, offer: string) =>
      this.zone.run(() => this.receiveOffer$.next({ senderId, offer }))
    );

    this.hub.on('ReceiveAnswer', (senderId: number, answer: string) =>
      this.zone.run(() => this.receiveAnswer$.next({ senderId, answer }))
    );

    this.hub.on('ReceiveIceCandidate', (senderId: number, candidate: string) =>
      this.zone.run(() => this.receiveIceCandidate$.next({ senderId, candidate }))
    );
  }

  // =================================================
  // CHAT
  // =================================================
  setSelectedChat(chat: any) {
    this.historyLoaded = false;
    this.currentChatUserId = Number(chat.id);
    this.messages = [];
    this.messagesSubject.next([]);
    this.selectedChatSubject.next(chat);
    this.fetchLastSeen(chat.id);
  }

  async loadHistory(receiverId: number) {
    this.currentChatUserId = receiverId;

    const encrypted = await this.http
      .post<any[]>(`http://34.70.68.104:5000/api/Chat/history/${receiverId}`, {})
      .toPromise();

    const decrypted = await Promise.all(
      (encrypted || []).map(async m => ({
        ...m,
        message: await this.encryption.decrypt(m.message),
      }))
    );

    this.zone.run(() => {
      this.messages = decrypted;
      this.messagesSubject.next([...this.messages]);
      this.historyLoaded = true;
    });
  }

  sendMessage(receiverId: number, encryptedMessage: string) {
    return this.hub.invoke('SendMessage', receiverId, encryptedMessage);
  }

  // =================================================
  // CALL ACTIONS
  // =================================================
  callUser(receiverId: number) {
    return this.hub.invoke('CallUser', receiverId);
  }

  acceptCall(callerId: number) {
    return this.hub.invoke('AcceptCall', callerId);
  }

  rejectCall(callerId: number) {
    return this.hub.invoke('RejectCall', callerId);
  }

  endCall(otherUserId: number) {
    return this.hub.invoke('EndCall', otherUserId);
  }

  sendOffer(receiverId: number, offer: string) {
    return this.hub.invoke('SendOffer', receiverId, offer);
  }

  sendAnswer(receiverId: number, answer: string) {
    return this.hub.invoke('SendAnswer', receiverId, answer);
  }

  sendIceCandidate(receiverId: number, candidate: string) {
    return this.hub.invoke('SendIceCandidate', receiverId, candidate);
  }

  // =================================================
  // HELPERS
  // =================================================
  isUserOnline(userId: any): boolean {
    return this.onlineUsersSubject.value.has(String(userId));
  }

  getLastSeen(userId: any): string | null {
    return this.lastSeenSubject.value[String(userId)] || null;
  }

  private getUserIdFromToken(): string {
    const token = localStorage.getItem('token');
    if (!token) return '';
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'
    ];
  }

  private fetchLastSeen(userId: number) {
    this.http
      .post<any>(`http://34.70.68.104:5000/api/Chat/last-seen/${userId}`, {})
      .subscribe(res => {
        this.lastSeenSubject.next({
          ...this.lastSeenSubject.value,
          [userId]: res,
        });
      });
  }

  // =================================================
  // HEARTBEAT
  // =================================================
  private startHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      if (this.hub?.state === signalR.HubConnectionState.Connected) {
        this.hub.invoke('Heartbeat').catch(() => {});
      }
    }, 10000);
  }

  ngOnDestroy() {
    clearInterval(this.heartbeatInterval);
    this.hub?.stop();
  }
}