-- Divine Hub | PlaceId 81842420270254 | dump 2026-12-14 (ZX dump, 01_INFO_JOGO + C_xx_SCRIPTS)
-- Plain Lua 5.1 syntax on purpose: runs on any executor and syntax-checks outside Roblox.
-- Executor/account risk: Hyperion-era clients ban on detection; use an alt account.
-- Needs executor globals: firetouchinterest, fireproximityprompt (each feature gates itself if missing).
-- RightShift hides/shows the window.

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UIS = game:GetService("UserInputService")
local HttpService = game:GetService("HttpService")
local VirtualUser = game:GetService("VirtualUser")
local LP = Players.LocalPlayer

if getgenv then
	if getgenv().DivineHubUnload then pcall(getgenv().DivineHubUnload) end
end

-- ===================================================================
-- REMOTE TABLE. Every row: name | preferred parent | kind | provenance
-- tier "derived" = call shape read from decompiled client script, not run live.
-- ===================================================================
local REMOTES = {
	-- [ReplicatedStorage.GrabRemotes.GrabBrainrot | place 81842420270254 | dump 2026-12-14 | derived: FireServer("Start", brainrotName, baseName)]
	Grab = { name = "GrabBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.GrabRemotes.SellBrainrot | dump 2026-12-14 | derived: FireServer(brainrotName, baseName)]
	Sell = { name = "SellBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.BrainrotRemotes.PurchaseBrainrot | dump 2026-12-14 | derived: FireServer(BrainrotId string)]
	Purchase = { name = "PurchaseBrainrot", parent = "BrainrotRemotes" },
	-- [ReplicatedStorage.DoRebirth | dump 2026-12-14 | derived: FireServer() no args, GetRebirthInfo:InvokeServer() returns {currentMoney, moneyRequired, maxed, locked}]
	Rebirth = { name = "DoRebirth" },
	RebirthInfo = { name = "GetRebirthInfo" },
	-- [ReplicatedStorage.DailyRewardsRemote | dump 2026-12-14 | derived: InvokeServer("Claim"), InvokeServer("State")]
	Daily = { name = "DailyRewardsRemote" },
	-- [ReplicatedStorage.RedeemCode | dump 2026-12-14 | derived: FireServer(codeText, attemptCounter)]
	Redeem = { name = "RedeemCode" },
	-- [ReplicatedStorage.RequestSpin | dump 2026-12-14 | UNVERIFIED args: FireServer() seen in C_05, ClaimReward needs a server token]
	Spin = { name = "RequestSpin" },
	-- [ReplicatedStorage.BuyIngredient | dump 2026-12-14 | derived: FireServer(ingredientName)]
	BuyIngredient = { name = "BuyIngredient" },
}

local cache = {}
local function getRemote(key)
	local row = REMOTES[key]
	if not row then return nil end
	local hit = cache[key]
	if hit and hit.Parent then return hit end
	for _, d in ipairs(RS:GetDescendants()) do
		if d.Name == row.name and (d:IsA("RemoteEvent") or d:IsA("RemoteFunction")) then
			if not row.parent or (d.Parent and d.Parent.Name == row.parent) then
				cache[key] = d
				return d
			end
		end
	end
	return nil
end

local function fire(key, ...)
	local r = getRemote(key)
	if not r then
		warn("[DivineHub] remote missing, feature gated: " .. key)
		return false, nil
	end
	local args = { ... }
	if r:IsA("RemoteFunction") then
		local ok, res = pcall(function() return r:InvokeServer(unpack(args)) end)
		return ok, res
	end
	local ok = pcall(function() r:FireServer(unpack(args)) end)
	return ok, nil
end

-- ===================================================================
-- CONFIG
-- ===================================================================
local DEFAULTS = {
	autoCollect = false, collectInterval = 2,
	autoBuy = false, buyInterval = 0.4, buyMinEarn = 0,
	autoRebirth = false, rebirthInterval = 5,
	autoDaily = false,
	autoSpin = false, spinInterval = 6,
	autoSteal = false, stealInterval = 0.5, stealMinEarn = 0,
	instantPrompts = false,
	autoBuyIngredient = false, ingredientName = "", ingredientInterval = 1,
	walkSpeed = 16, jumpPower = 50, applySpeed = false,
	infJump = false, noclip = false, antiAfk = true,
	espBrainrot = false,
	redeemText = "",
}
local CFG = {}
for k, v in pairs(DEFAULTS) do CFG[k] = v end

local FILE = "DivineHub_81842420270254.json"
local function saveConfig()
	if not writefile then warn("[DivineHub] writefile missing") return end
	pcall(function() writefile(FILE, HttpService:JSONEncode(CFG)) end)
end
local function loadConfig()
	if not (isfile and readfile) or not isfile(FILE) then return end
	local ok, data = pcall(function() return HttpService:JSONDecode(readfile(FILE)) end)
	if ok and type(data) == "table" then
		for k, v in pairs(data) do
			if DEFAULTS[k] ~= nil and type(v) == type(DEFAULTS[k]) then CFG[k] = v end
		end
	end
end
loadConfig()

-- ===================================================================
-- WORLD HELPERS
-- ===================================================================
local running = true
local conns = {}
local function track(c) conns[#conns + 1] = c return c end

local function hrp()
	local c = LP.Character
	return c and c:FindFirstChild("HumanoidRootPart") or nil
end
local function humanoid()
	local c = LP.Character
	return c and c:FindFirstChildOfClass("Humanoid") or nil
end
local function ownBaseName()
	return LP:GetAttribute("BaseName")
end
local function basesFolder()
	return workspace:FindFirstChild("Bases")
end
local function ownBase()
	local n, b = ownBaseName(), basesFolder()
	if not n or not b then return nil end
	return b:FindFirstChild(n)
end
local function earnOf(inst)
	local cur = inst
	for _ = 1, 4 do
		if not cur then break end
		local e = tonumber(cur:GetAttribute("Earn"))
		if e then return e end
		cur = cur.Parent
	end
	return 0
end

local function touch(part)
	local root = hrp()
	if not (root and firetouchinterest and part and part.Parent) then return false end
	firetouchinterest(root, part, 0)
	firetouchinterest(root, part, 1)
	return true
end

local function press(prompt)
	if not (fireproximityprompt and prompt and prompt.Parent) then return false end
	prompt.HoldDuration = 0
	prompt.RequiresLineOfSight = false
	prompt.MaxActivationDistance = 1000
	fireproximityprompt(prompt)
	return true
end

-- ===================================================================
-- FEATURES
-- ===================================================================
local function doCollect()
	local base = ownBase()
	if not base then return end
	for _, d in ipairs(base:GetDescendants()) do
		if d.Name == "Collect" and d:IsA("BasePart") and d:FindFirstChildOfClass("TouchTransmitter") then
			touch(d)
		end
	end
end

local lastBuy = {}
local function doBuy()
	local now = os.clock()
	for _, m in ipairs(workspace:GetChildren()) do
		if m:IsA("Model") then
			local pp = m:FindFirstChild("PromptPart")
			local prompt = pp and pp:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				local id = m:GetAttribute("BrainrotId") or pp:GetAttribute("BrainrotId") or prompt:GetAttribute("BrainrotId")
				if id ~= nil and tostring(id) ~= "" then
					id = tostring(id)
					local earn = tonumber(m:GetAttribute("Earn")) or tonumber(pp:GetAttribute("Earn")) or 0
					if earn >= CFG.buyMinEarn and now >= (lastBuy[id] or 0) then
						lastBuy[id] = now + 0.25
						fire("Purchase", id)
					end
				end
			end
		end
	end
end

local function doRebirth()
	local ok, info = fire("RebirthInfo")
	if ok and type(info) == "table" then
		if info.maxed == true or info.locked == true then return end
		local have, need = tonumber(info.currentMoney), tonumber(info.moneyRequired)
		if have and need and have < need then return end
	end
	fire("Rebirth")
end

local function doSteal()
	local bases = basesFolder()
	if not bases then return end
	local mine = ownBaseName()
	for _, base in ipairs(bases:GetChildren()) do
		if base.Name ~= mine then
			for _, d in ipairs(base:GetDescendants()) do
				if d:IsA("ProximityPrompt") and d.Name == "StealPrompt" and d.Enabled then
					if earnOf(d) >= CFG.stealMinEarn then
						press(d)
					end
				end
			end
		end
	end
end

local function applyInstantPrompts()
	for _, d in ipairs(workspace:GetDescendants()) do
		if d:IsA("ProximityPrompt") then d.HoldDuration = 0 end
	end
end

-- ESP -------------------------------------------------------------
local espObjects = {}
local function clearEsp()
	for inst, pack in pairs(espObjects) do
		if pack.hl then pack.hl:Destroy() end
		if pack.bb then pack.bb:Destroy() end
		espObjects[inst] = nil
	end
end
local function updateEsp()
	for inst, pack in pairs(espObjects) do
		if not inst.Parent then
			if pack.hl then pack.hl:Destroy() end
			if pack.bb then pack.bb:Destroy() end
			espObjects[inst] = nil
		end
	end
	for _, m in ipairs(workspace:GetChildren()) do
		if m:IsA("Model") and m:FindFirstChild("PromptPart") and not espObjects[m] then
			local hl = Instance.new("Highlight")
			hl.FillTransparency = 0.7
			hl.OutlineColor = Color3.fromRGB(180, 120, 255)
			hl.FillColor = Color3.fromRGB(120, 60, 220)
			hl.Adornee = m
			hl.Parent = m
			local bb = Instance.new("BillboardGui")
			bb.Size = UDim2.fromOffset(160, 36)
			bb.StudsOffset = Vector3.new(0, 4, 0)
			bb.AlwaysOnTop = true
			bb.Adornee = m:FindFirstChild("PromptPart")
			local lbl = Instance.new("TextLabel")
			lbl.Size = UDim2.fromScale(1, 1)
			lbl.BackgroundTransparency = 1
			lbl.TextColor3 = Color3.fromRGB(235, 220, 255)
			lbl.TextStrokeTransparency = 0.4
			lbl.Font = Enum.Font.GothamBold
			lbl.TextSize = 14
			lbl.Text = m.Name .. "  +" .. tostring(m:GetAttribute("Earn") or "?") .. "/s"
			lbl.Parent = bb
			bb.Parent = m:FindFirstChild("PromptPart")
			espObjects[m] = { hl = hl, bb = bb }
		end
	end
end

-- ===================================================================
-- LOOPS
-- ===================================================================
local timers = {}
local function due(key, interval)
	local now = os.clock()
	if now >= (timers[key] or 0) then
		timers[key] = now + math.max(interval, 0.05)
		return true
	end
	return false
end

local dailyDone = false
task.spawn(function()
	while running do
		pcall(function()
			if CFG.autoCollect and due("collect", CFG.collectInterval) then doCollect() end
			if CFG.autoBuy and due("buy", CFG.buyInterval) then doBuy() end
			if CFG.autoRebirth and due("rebirth", CFG.rebirthInterval) then doRebirth() end
			if CFG.autoSteal and due("steal", CFG.stealInterval) then doSteal() end
			if CFG.autoSpin and due("spin", CFG.spinInterval) then fire("Spin") end
			if CFG.autoBuyIngredient and CFG.ingredientName ~= "" and due("ingr", CFG.ingredientInterval) then
				fire("BuyIngredient", CFG.ingredientName)
			end
			if CFG.autoDaily and not dailyDone and due("daily", 30) then
				local ok = fire("Daily", "Claim")
				if ok then dailyDone = true end
			end
			if CFG.espBrainrot and due("esp", 1) then updateEsp() end
			if CFG.instantPrompts and due("prompts", 3) then applyInstantPrompts() end
		end)
		task.wait(0.1)
	end
end)

track(RunService.Stepped:Connect(function()
	local c = LP.Character
	if not c then return end
	if CFG.noclip then
		for _, p in ipairs(c:GetDescendants()) do
			if p:IsA("BasePart") then p.CanCollide = false end
		end
	end
	if CFG.applySpeed then
		local h = humanoid()
		if h then
			h.WalkSpeed = CFG.walkSpeed
			h.UseJumpPower = true
			h.JumpPower = CFG.jumpPower
		end
	end
end))

track(UIS.JumpRequest:Connect(function()
	if CFG.infJump then
		local h = humanoid()
		if h then h:ChangeState(Enum.HumanoidStateType.Jumping) end
	end
end))

track(LP.Idled:Connect(function()
	if CFG.antiAfk then
		pcall(function()
			VirtualUser:CaptureController()
			VirtualUser:ClickButton2(Vector2.new())
		end)
	end
end))

-- ===================================================================
-- UI
-- ===================================================================
local COL = {
	bg = Color3.fromRGB(18, 16, 28), panel = Color3.fromRGB(28, 24, 44),
	accent = Color3.fromRGB(150, 90, 255), text = Color3.fromRGB(235, 230, 250),
	dim = Color3.fromRGB(150, 140, 180), off = Color3.fromRGB(52, 46, 76),
}

local function corner(o, r)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, r or 6)
	c.Parent = o
end

local gui = Instance.new("ScreenGui")
gui.Name = "DivineHub"
gui.ResetOnSpawn = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
local parentOk = false
if gethui then parentOk = pcall(function() gui.Parent = gethui() end) end
if not parentOk then
	parentOk = pcall(function() gui.Parent = game:GetService("CoreGui") end)
end
if not parentOk then gui.Parent = LP:WaitForChild("PlayerGui") end

local win = Instance.new("Frame")
win.Size = UDim2.fromOffset(460, 420)
win.Position = UDim2.new(0.5, -230, 0.5, -210)
win.BackgroundColor3 = COL.bg
win.BorderSizePixel = 0
win.Parent = gui
corner(win, 10)

local bar = Instance.new("TextLabel")
bar.Size = UDim2.new(1, 0, 0, 34)
bar.BackgroundColor3 = COL.panel
bar.BorderSizePixel = 0
bar.Text = "  DIVINE HUB   |   place 81842420270254"
bar.TextXAlignment = Enum.TextXAlignment.Left
bar.TextColor3 = COL.text
bar.Font = Enum.Font.GothamBold
bar.TextSize = 14
bar.Parent = win
corner(bar, 10)

do -- drag
	local dragging, startPos, startMouse = false, nil, nil
	track(bar.InputBegan:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging, startPos, startMouse = true, win.Position, i.Position
		end
	end))
	track(UIS.InputChanged:Connect(function(i)
		if dragging and (i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch) then
			local d = i.Position - startMouse
			win.Position = UDim2.new(startPos.X.Scale, startPos.X.Offset + d.X, startPos.Y.Scale, startPos.Y.Offset + d.Y)
		end
	end))
	track(UIS.InputEnded:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = false
		end
	end))
end

track(UIS.InputBegan:Connect(function(i, gp)
	if not gp and i.KeyCode == Enum.KeyCode.RightShift then win.Visible = not win.Visible end
end))

local tabBar = Instance.new("Frame")
tabBar.Size = UDim2.new(1, -16, 0, 28)
tabBar.Position = UDim2.fromOffset(8, 40)
tabBar.BackgroundTransparency = 1
tabBar.Parent = win
local tl = Instance.new("UIListLayout")
tl.FillDirection = Enum.FillDirection.Horizontal
tl.Padding = UDim.new(0, 6)
tl.Parent = tabBar

local pages, tabButtons = {}, {}
local function selectTab(name)
	for n, p in pairs(pages) do p.Visible = (n == name) end
	for n, b in pairs(tabButtons) do b.BackgroundColor3 = (n == name) and COL.accent or COL.off end
end

local function newTab(name)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(78, 28)
	b.BackgroundColor3 = COL.off
	b.Text = name
	b.TextColor3 = COL.text
	b.Font = Enum.Font.GothamBold
	b.TextSize = 12
	b.AutoButtonColor = false
	b.Parent = tabBar
	corner(b, 6)
	local page = Instance.new("ScrollingFrame")
	page.Size = UDim2.new(1, -16, 1, -80)
	page.Position = UDim2.fromOffset(8, 74)
	page.BackgroundTransparency = 1
	page.BorderSizePixel = 0
	page.ScrollBarThickness = 4
	page.CanvasSize = UDim2.new(0, 0, 0, 0)
	page.AutomaticCanvasSize = Enum.AutomaticSize.Y
	page.Visible = false
	page.Parent = win
	local ll = Instance.new("UIListLayout")
	ll.Padding = UDim.new(0, 6)
	ll.Parent = page
	pages[name] = page
	tabButtons[name] = b
	track(b.MouseButton1Click:Connect(function() selectTab(name) end))
	return page
end

local function row(page)
	local f = Instance.new("Frame")
	f.Size = UDim2.new(1, -8, 0, 32)
	f.BackgroundColor3 = COL.panel
	f.BorderSizePixel = 0
	f.Parent = page
	corner(f, 6)
	return f
end

local function label(f, text, w)
	local l = Instance.new("TextLabel")
	l.Size = UDim2.new(w or 0.6, 0, 1, 0)
	l.Position = UDim2.fromOffset(10, 0)
	l.BackgroundTransparency = 1
	l.Text = text
	l.TextXAlignment = Enum.TextXAlignment.Left
	l.TextColor3 = COL.text
	l.Font = Enum.Font.Gotham
	l.TextSize = 13
	l.Parent = f
	return l
end

local function addToggle(page, text, key, onChange)
	local f = row(page)
	label(f, text)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(54, 22)
	b.Position = UDim2.new(1, -64, 0.5, -11)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 12
	b.TextColor3 = COL.text
	b.AutoButtonColor = false
	b.Parent = f
	corner(b, 11)
	local function paint()
		b.Text = CFG[key] and "ON" or "OFF"
		b.BackgroundColor3 = CFG[key] and COL.accent or COL.off
	end
	paint()
	track(b.MouseButton1Click:Connect(function()
		CFG[key] = not CFG[key]
		paint()
		if onChange then onChange(CFG[key]) end
	end))
	return paint
end

local function addNumber(page, text, key, minv, maxv)
	local f = row(page)
	label(f, text)
	local tb = Instance.new("TextBox")
	tb.Size = UDim2.fromOffset(80, 22)
	tb.Position = UDim2.new(1, -90, 0.5, -11)
	tb.BackgroundColor3 = COL.off
	tb.TextColor3 = COL.text
	tb.Font = Enum.Font.Gotham
	tb.TextSize = 13
	tb.ClearTextOnFocus = false
	tb.Text = tostring(CFG[key])
	tb.Parent = f
	corner(tb, 5)
	track(tb.FocusLost:Connect(function()
		local n = tonumber(tb.Text)
		if n then
			CFG[key] = math.clamp(n, minv, maxv)
		end
		tb.Text = tostring(CFG[key])
	end))
end

local function addText(page, text, key)
	local f = row(page)
	label(f, text, 0.3)
	local tb = Instance.new("TextBox")
	tb.Size = UDim2.new(0.6, -10, 0, 22)
	tb.Position = UDim2.new(0.4, 0, 0.5, -11)
	tb.BackgroundColor3 = COL.off
	tb.TextColor3 = COL.text
	tb.Font = Enum.Font.Gotham
	tb.TextSize = 13
	tb.ClearTextOnFocus = false
	tb.PlaceholderText = "..."
	tb.Text = CFG[key]
	tb.Parent = f
	corner(tb, 5)
	track(tb.FocusLost:Connect(function() CFG[key] = tb.Text end))
end

local function addButton(page, text, fn)
	local f = row(page)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, -16, 0, 22)
	b.Position = UDim2.fromOffset(8, 5)
	b.BackgroundColor3 = COL.accent
	b.Text = text
	b.TextColor3 = COL.text
	b.Font = Enum.Font.GothamBold
	b.TextSize = 13
	b.AutoButtonColor = true
	b.Parent = f
	corner(b, 5)
	track(b.MouseButton1Click:Connect(function() pcall(fn) end))
end

-- MAIN --------------------------------------------------------------
local pMain = newTab("MAIN")
addToggle(pMain, "Auto collect money (own base)", "autoCollect")
addNumber(pMain, "Collect interval (s)", "collectInterval", 0.2, 60)
addToggle(pMain, "Auto buy from conveyor", "autoBuy")
addNumber(pMain, "Buy interval (s)", "buyInterval", 0.1, 30)
addNumber(pMain, "Buy only if Earn >=", "buyMinEarn", 0, 1e15)
addToggle(pMain, "Auto rebirth when affordable", "autoRebirth")
addNumber(pMain, "Rebirth check (s)", "rebirthInterval", 1, 120)
addToggle(pMain, "Auto claim daily reward", "autoDaily", function() dailyDone = false end)
addToggle(pMain, "Auto spin (UNVERIFIED args)", "autoSpin")
addNumber(pMain, "Spin interval (s)", "spinInterval", 1, 120)
addToggle(pMain, "Auto buy ingredient", "autoBuyIngredient")
addText(pMain, "Ingredient", "ingredientName")
addNumber(pMain, "Ingredient interval (s)", "ingredientInterval", 0.2, 60)
addText(pMain, "Code", "redeemText")
local redeemCounter = 0
addButton(pMain, "Redeem code", function()
	local code = CFG.redeemText
	if code == "" then return end
	redeemCounter = redeemCounter + 1
	fire("Redeem", code, redeemCounter)
end)

-- STEAL -------------------------------------------------------------
local pSteal = newTab("STEAL")
addToggle(pSteal, "Auto steal (StealPrompt, other bases)", "autoSteal")
addNumber(pSteal, "Steal interval (s)", "stealInterval", 0.1, 30)
addNumber(pSteal, "Steal only if Earn >=", "stealMinEarn", 0, 1e15)
addToggle(pSteal, "Instant prompts (HoldDuration 0)", "instantPrompts")

-- PLAYER ------------------------------------------------------------
local pPlayer = newTab("PLAYER")
addToggle(pPlayer, "Apply speed / jump", "applySpeed")
addNumber(pPlayer, "WalkSpeed", "walkSpeed", 1, 250)
addNumber(pPlayer, "JumpPower", "jumpPower", 1, 500)
addToggle(pPlayer, "Infinite jump", "infJump")
addToggle(pPlayer, "Noclip", "noclip")
addToggle(pPlayer, "Anti-AFK", "antiAfk")

-- VISUAL ------------------------------------------------------------
local pVisual = newTab("VISUAL")
addToggle(pVisual, "Brainrot ESP (conveyor)", "espBrainrot", function(on)
	if not on then clearEsp() end
end)

-- CONFIG ------------------------------------------------------------
local pConfig = newTab("CONFIG")
addButton(pConfig, "Save config (JSON)", saveConfig)
addButton(pConfig, "Load config (re-execute to repaint)", loadConfig)

local function unload()
	running = false
	clearEsp()
	for _, c in ipairs(conns) do pcall(function() c:Disconnect() end) end
	conns = {}
	if gui then gui:Destroy() end
	if getgenv then getgenv().DivineHubUnload = nil end
end
addButton(pConfig, "Unload hub", unload)
if getgenv then getgenv().DivineHubUnload = unload end

selectTab("MAIN")

-- startup report: which remotes resolved on this build
local missing = {}
for key in pairs(REMOTES) do
	if not getRemote(key) then missing[#missing + 1] = key end
end
if #missing > 0 then
	warn("[DivineHub] remotes not found on this build, features gated: " .. table.concat(missing, ", "))
end
if not firetouchinterest then warn("[DivineHub] firetouchinterest missing: auto collect gated") end
if not fireproximityprompt then warn("[DivineHub] fireproximityprompt missing: auto steal gated") end
print("[DivineHub] loaded. RightShift toggles the window.")
