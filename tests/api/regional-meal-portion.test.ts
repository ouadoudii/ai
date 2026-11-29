import { describe, expect, it } from 'vitest';
import { parseRegionalPortion as parse } from '../../src/domain/regional-meal-portion';

describe('regional portions anchored to a regional dish span', () => {
  it.each([
    ['تغديت جوج زلايف ديال ', '', 'جوج زلايف', 2, 'bowl'],
    ['أكلت صحن واحد من ', '', 'صحن واحد', 1, 'plate'],
    ['فطرت بنص ', ' مع الخبز', 'بنص', 0.5, 'serving'],
    ['كليت ربع    طبسيل ديال ', '', 'ربع    طبسيل', 0.25, 'plate'],
    ['klit jouj zlafa dyal ', '', 'jouj zlafa', 2, 'bowl'],
    ['أكلت نص كاس من ', '', 'نص كاس', 0.5, 'cup'],
    ['أكلت معلقتين كبار من ', '', 'معلقتين كبار', 2, 'tablespoon'],
    ['كليت ملعقتين صغار من ', '', 'ملعقتين صغار', 2, 'teaspoon'],
    ['كلت ١٥٠ غرام من ', '', '١٥٠ غرام', 150, 'gram'],
    ['كلت ', ' وزنه ۱۵۰ غرام', '۱۵۰ غرام', 150, 'gram'],
    ['شربت ٠٫٥ لتر من ', '', '٠٫٥ لتر', .5, 'liter'],
    ['I ate 150g of ', '', '150g', 150, 'gram'],
    ['I had half a plate of ', '', 'half a plate', 0.5, 'plate'],
    ['I ate half of a plate of ', '', 'half of a plate', 0.5, 'plate'],
    ['I had 1/2 a plate of ', '', '1/2 a plate', 0.5, 'plate'],
    ['J’ai mangé deux bols de ', '', 'deux bols', 2, 'bowl'],
    ['J’ai mangé un demi plat de ', '', 'un demi plat', .5, 'plate'],
    ['J’ai mangé un bol de ', '', 'un bol', 1, 'bowl'],
    ['I had one half plate of ', '', 'one half plate', .5, 'plate'],
    ['I had a half plate of ', '', 'a half plate', .5, 'plate'],
    ['I had a small bowl of ', '', 'a small bowl', 1, 'bowl'],
    ['J’ai mangé deux bols et demi de ', '', 'deux bols et demi', 2.5, 'bowl'],
    ['J’ai goûté une cuillère à soupe de ', '', 'une cuillère à soupe', 1, 'tablespoon'],
    ['J’ai goûté ¼ de portion de ', '', '¼ de portion', .25, 'serving'],
    ['أخذت فنجانين من ', '', 'فنجانين', 2, 'finjan'],
    ['أكلت ', ' (صحن ونص) مع سلطة', 'صحن ونص', 1.5, 'plate'],
    ['تعشيت ', '، طبق صغير ومعاه الخبز', 'طبق صغير', 1, 'plate'],
  ])('retains %, % as the original portion span', (before, after, text, value, unit) => {
    expect(parse(before as string, after as string)).toEqual({ status: 'explicit', text, value, unit });
  });

  it('retains a stated relative serving size without fabricating a number', () => {
    expect(parse('أكلت ', ' صغير مع الخبز')).toEqual({status:'explicit', text:'صغير', unit:'serving'});
    expect(parse('A small ', '')).toEqual({status:'explicit', text:'small', unit:'serving'});
  });

  it.each([
    ['كلت ', ' ما عارفش شحال', 'ما عارفش شحال'],
    ['أكلت ', '، ما أدري الكمية', 'ما أدري الكمية'],
    ['أكلت ', ' بس مش فاكر الكمية', 'مش فاكر الكمية'],
    ['J’ai mangé ', ' mais je sais pas combien', 'je sais pas combien'],
    ['I ate ', ' but grams', null],
    ['كلت شوية من ', '', 'شوية'],
    ['klit chwia dial ', '', 'chwia'],
    ['I ate about two bowls of ', '', 'about two bowls'],
    ['I ate two to three bowls of ', '', 'two to three bowls'],
    ['I ate 2–3 bowls of ', '', '2–3 bowls'],
    ['أكلت من ', ' الكمية: مش فاكر', 'مش فاكر'],
    ['أكلت ', ' كمية غير معروفة', 'غير معروفة'],
    ['أكلت ', ' ماقستش', 'ماقستش'],
    ['ماشي نص ', '', 'ماشي نص'],
    ['not two bowls of ', '', 'not two bowls'],
    ['أكلت ', ' -١٥٠ غرام', '-١٥٠ غرام'],
    ['أكلت 2 زلافتين ديال ', '', '2 زلافتين'],
    ['أكلت طبق من ', ' نصف طبق', 'نصف طبق'],
  ])('keeps uncertainty without inventing a number', (before, after, text) => {
    expect(parse(before as string, after as string)).toEqual(text === null ? {status:'missing'} : {status:'uncertain', text});
  });

  it.each([
    ['كلت ', ''],
    ['مع معلقة كبيرة زيت فوق ', ''],
    ['كلت ', ' مع جوج قطع خبز'],
    ['كلت ', ' وملعقة كبيرة زيت'],
    ['كلت ', ' و ٢ قطع خبز'],
    ['كلت ', ' وراها قطعة كبيرة خبز'],
    ['كلت ', '، 2 slices of bread'],
    ['كلت ', ' 2 pieces bread'],
    ['كلت ', ' بالزيت ٢ ملعقة'],
    ['فالعشا على 19:30 ', ''],
    ['فالعشا على الساعة ١٩ ', ''],
    ['فالعشا ١٩:٣٠ ', ''],
    ['I ate at 7 ', ''],
    ['I ate at 7 pm ', ''],
    ['I ate ', ' at 19:30'],
    ['I ate ', ' 19:30'],
    ['شربت كاس ديال أتاي وكليت ', ''],
  ])('does not borrow another ingredient amount or a clock', (before, after) => {
    expect(parse(before, after)).toEqual({status:'missing'});
  });

  it('accepts the serving before a dish without stealing quantities from bread/oil after it', () => {
    expect(parse('كلت نص طبسيل ديال ', ' مع ٢ قطع خبز وملعقة زيت'))
      .toEqual({status:'explicit',text:'نص طبسيل',value:.5,unit:'plate'});
  });
});
