import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Splash } from './components/Splash'
import { ErrorText } from './components/form'
import { useAuth } from './lib/auth'
import { useCareer } from './lib/career'
import { CareerForm } from './pages/CareerForm'
import { Careers } from './pages/Careers'
import { Compare } from './pages/Compare'
import { Dashboard } from './pages/Dashboard'
import { Development } from './pages/Development'
import { Import } from './pages/Import'
import { Login } from './pages/Login'
import { PlayerDetail } from './pages/PlayerDetail'
import { Scouting } from './pages/Scouting'
import { ScoutingRegion } from './pages/ScoutingRegion'
import { StaffEdit } from './pages/StaffEdit'
import { SettingsPage } from './pages/Settings'
import { AttributesHub } from './pages/settings/Attributes'
import { ColumnsSettings } from './pages/settings/Columns'
import { RegionsSettings } from './pages/settings/Regions'
import { RoleWeightsSettings } from './pages/settings/RoleWeights'
import { RolesSettings } from './pages/settings/Roles'
import { StaffRatingsSettings } from './pages/settings/StaffRatings'
import { StatusesSettings } from './pages/settings/Statuses'
import { NotFound } from './pages/Simple'
import { Achievements } from './pages/Achievements'
import { Check } from './pages/Check'
import { Competition } from './pages/Competition'
import { Competitions } from './pages/Competitions'
import { Match } from './pages/Match'
import { Tactics } from './pages/Tactics'
import { BestXI } from './pages/BestXI'
import { BottomBarSettings } from './pages/settings/BottomBar'
import { NamesSettings } from './pages/settings/Names'
import { PersonalitySettings } from './pages/settings/Personality'
import { FmCodesSettings } from './pages/settings/FmCodes'
import { TrainingSessionsSettings } from './pages/settings/TrainingSessions'
import { TrainingFocusesSettings } from './pages/settings/TrainingFocuses'
import { FocusWeightsSettings } from './pages/settings/FocusWeights'
import { TacticalStylesSettings } from './pages/settings/TacticalStyles'
import { MatchDataSettings } from './pages/settings/MatchData'
import { OlderRolesSettings } from './pages/settings/OlderRoles'
import { PicturesSettings } from './pages/settings/Pictures'
import { SettingsGuide } from './pages/settings/Guide'
import { MediaHandlingSettings } from './pages/settings/MediaHandling'
import { TrainingRolesSettings } from './pages/settings/TrainingRoles'
import { StatProfilesSettings } from './pages/settings/StatProfiles'
import { BenchmarksSettings } from './pages/settings/Benchmarks'
import { TacticRulesSettings } from './pages/settings/TacticRules'
import { GameIdeasSettings } from './pages/settings/GameIdeas'
import { TacticAssistant } from './pages/TacticAssistant'
import { TraitsSettings } from './pages/settings/TraitNames'
import { Training } from './pages/Training'
import {
  CsvSettingsPage,
  PizzaSettingsPage,
  PlansSettingsPage,
  PositionOrderSettings,
  RoleWarningsSettings,
  SeasonSettings,
  TacticsSettings,
} from './pages/settings/TacticsSettings'
import { InstructionsSettings, PlayerInstructionsSettings } from './pages/settings/Instructions'
import { DatabaseSettings } from './pages/settings/Database'
import { ClubLeaguesSettings } from './pages/settings/ClubLeagues'
import { ColoursSettings } from './pages/settings/Colours'
import { NoteCategoriesSettings } from './pages/settings/NoteCategories'
import { Notes } from './pages/Notes'
import { StaffAttributesSettings } from './pages/settings/StaffAttributes'
import { Explain } from './pages/Explain'
import { Squad } from './pages/Squad'
import { Staff } from './pages/Staff'
import { World } from './pages/World'
import { WorldStaff } from './pages/WorldStaff'
import { WorldPlayer } from './pages/WorldPlayer'

export default function App() {
  const { session, loading } = useAuth()
  if (loading) return <Splash />
  if (!session) return <Login />
  return <SignedIn />
}

function SignedIn() {
  const { current, loading, error } = useCareer()
  if (loading) return <Splash message="Loading careers…" />
  if (error)
    return (
      <div className="grid h-full place-items-center px-4">
        <ErrorText error={error} />
      </div>
    )
  if (!current) return <FirstCareer />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="squad" element={<Squad />} />
        <Route path="squad/:id" element={<PlayerDetail />} />
        <Route path="staff" element={<Staff />} />
        <Route path="development" element={<Development />} />
        <Route path="compare" element={<Compare />} />
        <Route path="world" element={<World />} />
        <Route path="world-staff" element={<WorldStaff />} />
        <Route path="world/:id" element={<WorldPlayer />} />
        <Route path="staff/:id" element={<StaffEdit />} />
        <Route path="scouting" element={<Scouting />} />
        <Route path="scouting/:regionId" element={<ScoutingRegion />} />
        <Route path="achievements" element={<Achievements />} />
        <Route path="careers" element={<Careers />} />
        <Route path="import" element={<Import />} />
        <Route path="check" element={<Check />} />
        <Route path="competitions" element={<Competitions />} />
        <Route path="tactics" element={<Tactics />} />
        <Route path="tactics/assistant" element={<TacticAssistant />} />
        <Route path="training" element={<Training />} />
        <Route path="best-xi" element={<BestXI />} />
        <Route path="competitions/:dbId" element={<Competition />} />
        <Route path="competitions/:dbId/match/:key" element={<Match />} />
        <Route path="explain" element={<Explain />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/statuses" element={<StatusesSettings />} />
        <Route path="settings/attributes" element={<AttributesHub />} />
        <Route
          path="settings/layout"
          element={<Navigate to="/settings/attributes?tab=layout" replace />}
        />
        <Route path="settings/columns" element={<ColumnsSettings />} />
        <Route path="settings/regions" element={<RegionsSettings />} />
        <Route path="settings/roles" element={<RolesSettings />} />
        <Route path="settings/role-weights" element={<RoleWeightsSettings />} />
        <Route path="settings/staff-ratings" element={<StaffRatingsSettings />} />
        <Route path="settings/bottom-bar" element={<BottomBarSettings />} />
        <Route path="settings/staff-attributes" element={<StaffAttributesSettings />} />
        <Route path="settings/names" element={<NamesSettings />} />
        <Route path="settings/personality" element={<PersonalitySettings />} />
        <Route path="settings/instructions" element={<InstructionsSettings />} />
        <Route path="settings/player-instructions" element={<PlayerInstructionsSettings />} />
        <Route path="settings/fm-codes" element={<FmCodesSettings />} />
        <Route path="settings/tactics" element={<TacticsSettings />} />
        <Route path="settings/seasons" element={<SeasonSettings />} />
        <Route path="settings/position-order" element={<PositionOrderSettings />} />
        <Route path="settings/training-sessions" element={<TrainingSessionsSettings />} />
        <Route path="settings/training-focuses" element={<TrainingFocusesSettings />} />
        <Route path="settings/focus-suggestion" element={<FocusWeightsSettings />} />
        <Route path="settings/tactical-styles" element={<TacticalStylesSettings />} />
        <Route path="settings/match-data" element={<MatchDataSettings />} />
        <Route path="settings/older-roles" element={<OlderRolesSettings />} />
        <Route path="settings/pictures" element={<PicturesSettings />} />
        <Route path="settings/guide" element={<SettingsGuide />} />
        <Route path="settings/media-handling" element={<MediaHandlingSettings />} />
        <Route path="settings/training-roles" element={<TrainingRolesSettings />} />
        <Route path="settings/stat-profiles" element={<StatProfilesSettings />} />
        <Route path="settings/benchmarks" element={<BenchmarksSettings />} />
        <Route path="settings/pizza" element={<PizzaSettingsPage />} />
        <Route path="settings/csv" element={<CsvSettingsPage />} />
        <Route path="settings/plans" element={<PlansSettingsPage />} />
        <Route path="settings/club-leagues" element={<ClubLeaguesSettings />} />
        <Route path="settings/tactic-rules" element={<TacticRulesSettings />} />
        <Route path="settings/game-ideas" element={<GameIdeasSettings />} />
        <Route path="settings/traits" element={<TraitsSettings />} />
        <Route path="settings/trait-guide" element={<Navigate to="/settings/traits" replace />} />
        <Route path="settings/role-warnings" element={<RoleWarningsSettings />} />
        <Route path="settings/database" element={<DatabaseSettings />} />
        <Route path="settings/colours" element={<ColoursSettings />} />
        <Route path="settings/note-categories" element={<NoteCategoriesSettings />} />
        <Route path="notes" element={<Notes />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

function FirstCareer() {
  return (
    <div className="mx-auto grid min-h-full max-w-xl content-center gap-4 px-4 py-8 pt-safe">
      <h1 className="text-2xl font-bold tracking-tight">Create your first career</h1>
      <p className="text-sm text-muted">
        One career per FM save. You can add more later and switch between them.
      </p>
      <CareerForm />
    </div>
  )
}
