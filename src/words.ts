/* Every word a visitor sees, in English and Arabic. The staff screen is English only.
   The Arabic is a first draft by the developer: BHM should check it before the stand opens. */

export type Lang = 'en' | 'ar';

export const WORDS = {
  en: {
    welcome: 'Welcome to BHM Intelligence',
    lede: 'Leave your details and our team will be in touch.',
    name: 'Full name',
    email: 'Email',
    organisation: 'Organisation',
    role: 'Role',
    consent: 'I agree that BHM Capital may keep these details and contact me about its services.',
    submit: 'Continue',
    required: 'Please fill this in',
    badEmail: 'Please enter a valid email address',
    needConsent: 'Please tick the box to continue',
    saveFailed: 'Your details could not be saved. Please ask a member of our team.',
    thanks: 'Thank you, {name}',
    vipAsk: 'Would you like to book a 30-minute VIP meeting with our team at the stand?',
    vipYes: 'Book a VIP meeting',
    vipNo: 'No thanks, finish',
    pickTime: 'Choose a time for your VIP meeting',
    finish: 'Finish',
    offline: 'We can’t reach the booking calendar right now. We have noted your request, and our team will contact you to arrange a time.',
    booked: 'Your VIP meeting is booked',
    bookedText: 'A confirmation is on its way to your email. We look forward to seeing you.',
    still: 'Are you still there?',
    stillYes: 'I’m still here',
    clearing: 'Starting over in {n} s',
    other: 'العربية',
  },
  ar: {
    welcome: 'مرحباً بكم في BHM Intelligence',
    lede: 'سجّل بياناتك وسيتواصل معك فريقنا.',
    name: 'الاسم الكامل',
    email: 'البريد الإلكتروني',
    organisation: 'المؤسسة',
    role: 'المسمى الوظيفي',
    consent: 'أوافق على أن تحتفظ BHM Capital بهذه البيانات وأن تتواصل معي بشأن خدماتها.',
    submit: 'متابعة',
    required: 'يرجى تعبئة هذا الحقل',
    badEmail: 'يرجى إدخال بريد إلكتروني صحيح',
    needConsent: 'يرجى تحديد المربع للمتابعة',
    saveFailed: 'تعذّر حفظ بياناتك. يرجى التوجه إلى أحد أعضاء فريقنا.',
    thanks: 'شكراً لك، {name}',
    vipAsk: 'هل تودّ حجز اجتماع خاص لمدة 30 دقيقة مع فريقنا في الجناح؟',
    vipYes: 'احجز اجتماعاً خاصاً',
    vipNo: 'لا شكراً، إنهاء',
    pickTime: 'اختر موعداً لاجتماعك الخاص',
    finish: 'إنهاء',
    offline: 'تعذّر الوصول إلى تقويم الحجز حالياً. سجّلنا طلبك، وسيتواصل معك فريقنا لتحديد موعد.',
    booked: 'تم حجز اجتماعك الخاص',
    bookedText: 'سيصلك تأكيد على بريدك الإلكتروني. نتطلع إلى لقائك.',
    still: 'هل ما زلت هنا؟',
    stillYes: 'نعم، ما زلت هنا',
    clearing: 'سنبدأ من جديد خلال {n} ثانية',
    other: 'English',
  },
} as const satisfies Record<Lang, Record<string, string>>;

export type WordKey = keyof (typeof WORDS)['en'];

export function word(lang: Lang, key: WordKey, fill: Record<string, string | number> = {}): string {
  return WORDS[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => String(fill[k] ?? ''));
}
