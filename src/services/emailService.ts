// src/services/emailService.ts
import nodemailer from "nodemailer";

export class EmailService {
  static async sendResetCode(to: string, code: string) {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      to,
      from: process.env.EMAIL_USER,
      subject: "בקשה לאתחול סיסמה",
      text: `הודעה זו נשלחה מכיוון שאת/ה או מישהו אחר ביקשו לאתחל את הסיסמה של חשבונך לאתר ניהול מורים.\n\n
            הקוד שלך הוא:\n\n
            ${code}\n\n
            במידה ולא ביקשתם לשנות סיסמה, אנא התעלמו מהודעה זו`,
    };

    await transporter.sendMail(mailOptions);
  }
}
