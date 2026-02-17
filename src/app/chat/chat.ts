import { Component } from '@angular/core';
import { Sidebar } from "./sidebar/sidebar";
import { ChatWindow } from "./chat-window/chat-window";
import { MessageInput } from "./message-input/message-input";

@Component({
  selector: 'app-chat',
  imports: [Sidebar, ChatWindow, MessageInput],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
})
export class Chat {

}
