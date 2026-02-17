import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { PrimengModule } from '../../primeng.module';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChatService } from '../../services/chat-service';

@Component({
  selector: 'app-sidebar',
  imports: [PrimengModule,CommonModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar implements OnInit {
 chatList: any[] = [];
selectedChat:any

  constructor(private router: Router,private http: HttpClient, private cdr: ChangeDetectorRef, private chatService: ChatService) {}

ngOnInit(): void {
  this.getUserList()
}
  getUserList() {
    this.http
      .post<any[]>('http://34.70.68.104:5000/api/auth/users', {})
      .subscribe({
        next: (res) => {
          this.chatList = res || [];
           this.cdr.detectChanges(); 
        },
        error: (err) => {
          console.error(err);
        },
      });
  }
   trackByFn(index: number, item: any) {
  return item.id;
}
   selectChat(chat: any) {
    console.log("Selected chat is:", chat)
    this.selectedChat = chat.id;
    this.chatService.setSelectedChat(chat)
  
}

}
