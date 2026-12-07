/** FM attribute names grouped as shown in the game's player profile. */
export const ATTRIBUTE_GROUPS = {
  Technical: [
    'Corners',
    'Crossing',
    'Dribbling',
    'Finishing',
    'First Touch',
    'Free Kick Taking',
    'Heading',
    'Long Shots',
    'Long Throws',
    'Marking',
    'Passing',
    'Penalty Taking',
    'Tackling',
    'Technique',
  ],
  Mental: [
    'Aggression',
    'Anticipation',
    'Bravery',
    'Composure',
    'Concentration',
    'Decisions',
    'Determination',
    'Flair',
    'Leadership',
    'Off The Ball',
    'Positioning',
    'Team Work',
    'Vision',
    'Work Rate',
  ],
  Physical: [
    'Acceleration',
    'Agility',
    'Balance',
    'Jumping Reach',
    'Natural Fitness',
    'Pace',
    'Stamina',
    'Strength',
  ],
  Goalkeeping: [
    'Aerial Reach',
    'Command Of Area',
    'Communication',
    'Eccentricity',
    'Handling',
    'Kicking',
    'One On Ones',
    'Punching (Tendency)',
    'Reflexes',
    'Rushing Out (Tendency)',
    'Throwing',
  ],
} as const

/** Player profile fields stored in their own columns. */
export type CoreField =
  | 'fm_uid'
  | 'name'
  | 'positions'
  | 'squad_number'
  | 'age'
  | 'nation'
  | 'second_nation'
  | 'height_cm'
  | 'left_foot'
  | 'right_foot'
  | 'personality'

export type ColumnTarget =
  | { kind: 'core'; field: CoreField }
  | { kind: 'attribute'; name: string }
  | { kind: 'extra'; key: string }
