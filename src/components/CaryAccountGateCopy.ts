export const accountGateCopy={
 back:'رجوع',title:'أيامك. أنماطك.',intro:'ابدأ على هذا الجهاز أو استخدم حساباً لمزامنة تسجيلاتك.',signed:'مسجل الدخول باسم',account:'الحساب',continue:'متابعة',signout:'تسجيل الخروج',firstMeal:'سجّل أول وجبة',device:'ابدأ على هذا الجهاز',local:'بدون تسجيل. تبقى البيانات محلياً.',signin:'تسجيل الدخول',existing:'استخدم حساباً موجوداً.',create:'إنشاء حساب',sync:'للمزامنة بين الأجهزة.',welcome:'مرحباً بعودتك',email:'البريد الإلكتروني',password:'كلمة المرور',emailRequired:'أدخل بريدك الإلكتروني.',emailInvalid:'أدخل بريداً إلكترونياً صالحاً.',passwordRequired:'أدخل كلمة المرور.',passwordTooShort:'استخدم ستة أحرف على الأقل في كلمة المرور.',wait:'لحظة…',newAccount:'إنشاء حساب جديد',haveAccount:'لديك حساب؟ سجّل الدخول',created:'تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.',failed:'تعذر تسجيل الدخول',recovery:'راجع بياناتك أو حاول مرة أخرى بعد قليل. ويمكنك دائماً المتابعة على هذا الجهاز.',signupFailed:'تعذر إنشاء الحساب',signupRecovery:'راجع البريد الإلكتروني وكلمة المرور أو حاول بعد قليل. ويمكنك البدء على هذا الجهاز دون حساب.'
} as const;


export const englishAccountGateCopy = {
  back:'Back', title:'Your days. Your rhythm.', intro:'Start on this device, or use an account to sync your entries.',
  signed:'Signed in as', account:'Account', continue:'Continue', signout:'Sign out', firstMeal:'Log your first meal',
  device:'Start on this device', local:'No account needed. Your entries stay on this device.', signin:'Sign in',
  existing:'Use an existing account.', create:'Create an account', sync:'Sync across devices.', welcome:'Welcome back',
  email:'Email address', password:'Password', emailRequired:'Enter your email address.', emailInvalid:'Enter a valid email address.',
  passwordRequired:'Enter your password.', passwordTooShort:'Use at least six characters.', wait:'One moment…',
  newAccount:'Create a new account', haveAccount:'Already have an account? Sign in',
  created:'Account created. Confirm your email, then sign in.', failed:'Could not sign in',
  recovery:'Check your details or try again later. You can always continue on this device.',
  signupFailed:'Could not create an account', signupRecovery:'Check your details or try again later. You can start on this device without an account.',
} satisfies Record<keyof typeof accountGateCopy, string>;

export type AccountFeedbackKey = 'created' | 'failed' | 'signupFailed' | 'emailRequired' | 'emailInvalid' | 'passwordRequired' | 'passwordTooShort';

// Keep semantic feedback in state, never a translated string from a previous render.
export function accountFeedbackText(copy: Record<keyof typeof accountGateCopy, string>, key: AccountFeedbackKey | null): string {
  return key === null ? '' : copy[key];
}
