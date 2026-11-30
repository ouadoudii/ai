// Evidence and limits: docs/regional-meal-atlas.md.
// Labels are names, not ingredient lists. Variant aliases must be explicitly
// present as a whole phrase in the user's text; never infer one from a bare dish.
export type RegionalDishId = 'tajine' | 'couscous' | 'kabsa' | 'koshari' | 'mansaf';

export interface RegionalDishVariant {
  readonly label: string;
  readonly aliases: readonly string[];
}

export interface RegionalDish {
  readonly id: RegionalDishId;
  readonly label: string;
  readonly aliases: readonly string[];
  readonly variants: readonly RegionalDishVariant[];
}

export const REGIONAL_DISHES: readonly RegionalDish[] = [
  {
    id: 'tajine',
    label: 'طاجين',
    aliases: ['طاجين', 'تاجين', 'tajine', 'tagine', 'tajin'],
    variants: [
      {
        label: 'طاجين دجاج بالليمون المصير',
        aliases: [
          'طاجين دجاج بالليمون المصير', 'طاجين دجاج بالليمون المخلل',
          'طاجين الدجاج بالحامض مصير', 'طاجين دجاج بالحامض مصير', 'طاجين دجاج بالحامض المصير',
          'tajine djaj avec citron confit', 'tajine de poulet au citron confit',
          'chicken tagine with preserved lemon',
        ],
      },
      {
        label: 'طاجين دجاج بالزيتون',
        aliases: [
          'طاجين دجاج بالزيتون', 'طاجين الدجاج بالزيتون',
          'tajine djaj b zitoun', 'tajine de poulet aux olives', 'chicken tagine with olives',
        ],
      },
      {
        label: 'طاجين سمك بالخضار',
        aliases: [
          'طاجين سمك بالخضار', 'طاجين السمك بالخضر', 'طاجين الحوت بالخضرة',
          'tajine de poisson aux légumes', 'fish tagine with vegetables',
        ],
      },
      {
        label: 'طاجين لحم بالبرقوق',
        aliases: [
          'طاجين لحم بالبرقوق', 'طاجين اللحم بالبرقوق', 'طاجين لحم بالبرقوق المجفف',
          'tajine de viande aux pruneaux', 'meat tagine with prunes',
        ],
      },
      {
        label: 'طاجين دجاج',
        aliases: [
          'طاجين دجاج', 'طاجين الدجاج', 'طاجين جاج',
          'tajine دجاج', 'tajine djaj', 'tajine djej', 'tajine de poulet', 'chicken tagine',
        ],
      },
      {
        label: 'طاجين لحم',
        aliases: [
          'طاجين لحم', 'طاجين اللحم', 'tajine l7em',
          'tajine de viande', 'meat tagine',
        ],
      },
      {
        label: 'طاجين بالخضار',
        aliases: [
          'طاجين بالخضار', 'طاجين بالخضر', 'طاجين بالخضرة',
          'tajine aux légumes', 'tajine b lkhdra', 'vegetable tagine',
        ],
      },
      {
        label: 'طاجين سمك',
        aliases: [
          'طاجين سمك', 'طاجين السمك', 'طاجين الحوت',
          'tajine dyal l7out', 'tajine de poisson', 'fish tagine',
        ],
      },
    ],
  },
  {
    id: 'couscous',
    label: 'كسكس',
    aliases: ['كسكس', 'الكسكس', 'كسكسي', 'كسكسو', 'سكسو', 'كسكوس', 'couscous', 'kseksou', 'seksou', 'kuskus'],
    variants: [
      {
        label: 'كسكس بالخضار',
        aliases: [
          'كسكس بالخضار', 'كسكس بالخضر', 'كسكس بالخضرة', 'الكسكس بالخضار',
          'الكسكس بالخضر', 'الكسكس بالخضرة', 'كسكسو بالخضرة', 'سكسو بالخضرة',
          'couscous بالخضرة', 'couscous بالخضار', 'couscous aux légumes',
          'couscous b lkhdra', 'vegetable couscous',
        ],
      },
      {
        label: 'كسكس باللحم',
        aliases: ['كسكس باللحم', 'الكسكس باللحم', 'كسكسو باللحم', 'couscous à la viande', 'couscous b l7em', 'meat couscous'],
      },
      {
        label: 'كسكس بالدجاج',
        aliases: ['كسكس بالدجاج', 'الكسكس بالدجاج', 'كسكسو بالدجاج', 'couscous au poulet', 'couscous b djaj', 'chicken couscous'],
      },
      {
        label: 'كسكس بالسمك',
        aliases: ['كسكس بالسمك', 'كسكس بالحوت', 'الكسكس بالسمك', 'couscous au poisson', 'fish couscous'],
      },
    ],
  },
  {
    id: 'kabsa',
    label: 'كبسة',
    aliases: ['كبسة', 'الكبسة', 'كبسه', 'kabsa', 'kabsah', 'kabseh'],
    variants: [
      {
        label: 'كبسة دجاج',
        aliases: [
          'كبسة دجاج', 'كبسة الدجاج', 'كبسة بالدجاج', 'كبسه دجاج', 'كبسة فراخ',
          'kabsa djaj', 'kabsa dajaj', 'kabsa بالدجاج', 'kabsa au poulet', 'chicken kabsa',
        ],
      },
      {
        label: 'كبسة لحم',
        aliases: [
          'كبسة لحم', 'كبسة اللحم', 'كبسة باللحم', 'كبسه لحم',
          'kabsa la7m', 'kabsa لحم', 'kabsa à la viande', 'meat kabsa',
        ],
      },
    ],
  },
  {
    id: 'koshari',
    label: 'كشري',
    aliases: ['كشري', 'الكشري', 'كشاري', 'الكشاري', 'كشرى', 'koshari', 'koshary', 'kushari', 'kochari'],
    variants: [
      {
        label: 'كشري بالشطة',
        aliases: [
          'كشري بالشطة', 'كشري بالشطة الحارة', 'كشري حار', 'كشاري بالشطة',
          'koshari bel shatta', 'spicy koshari', 'koshary with hot sauce',
        ],
      },
      {
        label: 'ساندويتش كشري',
        aliases: [
          'ساندويتش كشري', 'ساندوتش كشري', 'سندوتش كشري', 'سندويتش كشري',
          'koshari sandwich', 'koshary sandwich', 'sandwich de koshary',
        ],
      },
    ],
  },
  {
    id: 'mansaf',
    label: 'منسف',
    aliases: ['منسف', 'المنسف', 'mansaf', 'mansaf jordanien', 'al-mansaf', 'manssef'],
    variants: [
      {
        label: 'منسف لحم',
        aliases: ['منسف لحم', 'منسف باللحم', 'mansaf la7m', 'meat mansaf'],
      },
      {
        label: 'منسف دجاج',
        aliases: ['منسف دجاج', 'منسف بالدجاج', 'منسف جاج', 'mansaf djaj', 'mansaf au poulet', 'chicken mansaf'],
      },
      {
        label: 'منسف بالبرغل',
        aliases: ['منسف بالبرغل', 'منسف برغل', 'mansaf with bulgur', 'mansaf au boulgour'],
      },
      {
        label: 'منسف بالجميد',
        aliases: ['منسف بالجميد', 'منسف جميد', 'mansaf bel jameed', 'mansaf with jameed'],
      },
    ],
  },
];
