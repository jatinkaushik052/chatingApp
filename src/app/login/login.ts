import { Component } from '@angular/core';
import { PrimengModule } from '../primeng.module';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-login',
  imports: [PrimengModule,CommonModule,FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  phone = '8859350000';
  password = '12345';

  constructor(private router: Router,private http: HttpClient) {}

  onLogin() {


  let payload={
    MobileNo: this.phone,
    password: this.password
  }
  this.http.post(
    'http://34.70.68.104:5000/api/auth/login',
    payload
  ).subscribe({
    next: (res: any) => {
      console.log('Login success', res);
      localStorage.setItem('token',res.token)
      this.router.navigate(['/chat']);

    // setTimeout(() => {
    //   this.chat_service.connect();
    // }, 1000);
    // this.loginForm.reset();

    },
    error: (err: HttpErrorResponse) => {
      console.error(err);
      alert(err.error?.message || 'Something went wrong');
    }
  });
}
}
