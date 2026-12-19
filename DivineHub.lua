-- Divine Hub | PlaceId 81842420270254 | dump 2026-12-14 (ZX dump, 01_INFO_JOGO + C_xx_SCRIPTS)
-- Load order: services -> config -> remotes -> error reporter -> UI (independent) -> gameplay.
-- The UI never depends on gameplay code; a failing piece is reported (banner + Output), never swallowed.
-- Plain Lua 5.1 syntax. RightShift hides/shows the window. "-" minimizes, "x" unloads.
-- Executor/account risk: Hyperion-era clients ban on detection; use an alt account.
-- Needs executor globals: firetouchinterest, fireproximityprompt (each feature gates itself if missing).

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UIS = game:GetService("UserInputService")
local HttpService = game:GetService("HttpService")
local VirtualUser = game:GetService("VirtualUser")
local TweenService = game:GetService("TweenService")
local LP = Players.LocalPlayer

if getgenv then
	local prev = getgenv().DivineHubUnload
	if prev then
		local ok, err = pcall(prev)
		if not ok then warn("[DivineHub] previous instance unload failed: " .. tostring(err)) end
	end
end

-- ===================================================================
-- REMOTE TABLE. Every row: name | preferred parent | provenance
-- "derived" = call shape read from decompiled client script, not run live.
-- ===================================================================
local REMOTES = {
	-- [ReplicatedStorage.GrabRemotes.GrabBrainrot | place 81842420270254 | dump 2026-12-14 | derived: FireServer("Start", brainrotName, baseName)]
	Grab = { name = "GrabBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.GrabRemotes.SellBrainrot | dump 2026-12-14 | derived: FireServer(brainrotName, baseName)]
	Sell = { name = "SellBrainrot", parent = "GrabRemotes" },
	-- [ReplicatedStorage.BrainrotRemotes.PurchaseBrainrot | dump 2026-12-14 | derived: FireServer(BrainrotId string)]
	Purchase = { name = "PurchaseBrainrot", parent = "BrainrotRemotes" },
	-- [ReplicatedStorage.DoRebirth | dump 2026-12-14 | derived: FireServer() no args; GetRebirthInfo:InvokeServer() returns {currentMoney, moneyRequired, maxed, locked}]
	Rebirth = { name = "DoRebirth" },
	RebirthInfo = { name = "GetRebirthInfo" },
	-- [ReplicatedStorage.DailyRewardsRemote | dump 2026-12-14 | derived: InvokeServer("Claim"), InvokeServer("State")]
	Daily = { name = "DailyRewardsRemote" },
	-- [ReplicatedStorage.RedeemCode | dump 2026-12-14 | derived: FireServer(codeText, attemptCounter)]
	Redeem = { name = "RedeemCode" },
	-- [ReplicatedStorage.RequestSpin | dump 2026-12-14 | UNVERIFIED args: FireServer() seen in C_05; ClaimReward needs a server token]
	Spin = { name = "RequestSpin" },
	-- [ReplicatedStorage.BuyIngredient | dump 2026-12-14 | derived: FireServer(ingredientName)]
	BuyIngredient = { name = "BuyIngredient" },
}

local remoteCache = {}
local function getRemote(key)
	local row = REMOTES[key]
	if not row then return nil end
	local hit = remoteCache[key]
	if hit and hit.Parent then return hit end
	for _, d in ipairs(RS:GetDescendants()) do
		if d.Name == row.name and (d:IsA("RemoteEvent") or d:IsA("RemoteFunction")) then
			if not row.parent or (d.Parent and d.Parent.Name == row.parent) then
				remoteCache[key] = d
				return d
			end
		end
	end
	return nil
end

local warnedRemote = {}
local function fire(key, ...)
	local r = getRemote(key)
	if not r then
		if not warnedRemote[key] then
			warnedRemote[key] = true
			warn("[DivineHub] remote missing on this build, feature gated: " .. key)
		end
		return false, nil
	end
	local args = { ... }
	if r:IsA("RemoteFunction") then
		local ok, res = pcall(function() return r:InvokeServer(unpack(args)) end)
		if not ok then warn("[DivineHub] " .. key .. " invoke failed: " .. tostring(res)) end
		return ok, res
	end
	local ok, err = pcall(function() r:FireServer(unpack(args)) end)
	if not ok then warn("[DivineHub] " .. key .. " fire failed: " .. tostring(err)) end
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
	redeemText = "", codeList = "",
}
local CFG = {}
for k, v in pairs(DEFAULTS) do CFG[k] = v end

local FILE = "DivineHub_81842420270254.json"
local function saveConfig()
	if not writefile then return false, "writefile missing in this executor" end
	local ok, err = pcall(function() writefile(FILE, HttpService:JSONEncode(CFG)) end)
	return ok, err
end
local function loadConfig()
	if not (isfile and readfile) then return false, "isfile/readfile missing in this executor" end
	if not isfile(FILE) then return false, "no saved config yet" end
	local ok, data = pcall(function() return HttpService:JSONDecode(readfile(FILE)) end)
	if not ok or type(data) ~= "table" then return false, tostring(data) end
	for k, v in pairs(data) do
		if DEFAULTS[k] ~= nil and type(v) == type(DEFAULTS[k]) then CFG[k] = v end
	end
	return true
end
do
	local ok, err = loadConfig()
	if not ok and err ~= "no saved config yet" then warn("[DivineHub] config not loaded: " .. tostring(err)) end
end

-- ===================================================================
-- CORE: lifecycle, error reporting (banner + Output)
-- ===================================================================
local running = true
local conns = {}
local function track(c) conns[#conns + 1] = c return c end

local function mountGui(name)
	local g = Instance.new("ScreenGui")
	g.Name = name
	g.ResetOnSpawn = false
	g.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	g.DisplayOrder = 999
	local mounted = false
	if gethui then mounted = pcall(function() g.Parent = gethui() end) end
	if not mounted then mounted = pcall(function() g.Parent = game:GetService("CoreGui") end) end
	if not mounted then g.Parent = LP:WaitForChild("PlayerGui") end
	return g
end

local failures = {}
local statusGui, statusLabel

local function refreshBanner()
	if #failures == 0 then return end
	if not statusGui then
		local ok, err = pcall(function()
			statusGui = mountGui("DivineHubStatus")
			local f = Instance.new("TextButton")
			f.Size = UDim2.new(0, 380, 0, 48)
			f.Position = UDim2.new(0.5, -190, 0, 8)
			f.BackgroundColor3 = Color3.fromRGB(70, 16, 40)
			f.BorderSizePixel = 0
			f.Text = ""
			f.AutoButtonColor = false
			f.Parent = statusGui
			local l = Instance.new("TextLabel")
			l.Size = UDim2.new(1, -12, 1, -6)
			l.Position = UDim2.new(0, 6, 0, 3)
			l.BackgroundTransparency = 1
			l.TextWrapped = true
			l.TextXAlignment = Enum.TextXAlignment.Left
			l.TextYAlignment = Enum.TextYAlignment.Top
			l.Font = Enum.Font.GothamMedium
			l.TextSize = 12
			l.TextColor3 = Color3.fromRGB(255, 205, 220)
			l.Parent = f
			statusLabel = l
			track(f.Activated:Connect(function() f.Visible = false end))
		end)
		if not ok then
			warn("[DivineHub] error banner could not be built: " .. tostring(err))
			return
		end
	end
	local last = failures[#failures]
	local first = string.match(last, "^[^\n]+") or last
	statusLabel.Text = string.format("Divine Hub: %d failure(s). Last: %s  (details in Output; tap to dismiss)", #failures, string.sub(first, 1, 150))
	statusLabel.Parent.Visible = true
end

local function traceback(e) return debug.traceback(tostring(e), 2) end

local function report(label, err)
	failures[#failures + 1] = label .. ": " .. tostring(err)
	warn("[DivineHub] " .. label .. " failed:\n" .. tostring(err))
	refreshBanner()
end

local function try(label, fn, ...)
	local ok, res = xpcall(fn, traceback, ...)
	if ok then return true, res end
	report(label, res)
	return false, nil
end

-- ===================================================================
-- UI LIBRARY (manual layout: no UIListLayout / AutomaticCanvasSize dependency)
-- ===================================================================
local COL = {
	bg = Color3.fromRGB(13, 11, 21), side = Color3.fromRGB(18, 15, 30),
	panel = Color3.fromRGB(25, 21, 40), panel2 = Color3.fromRGB(35, 30, 56),
	accent = Color3.fromRGB(160, 100, 255), accent2 = Color3.fromRGB(80, 170, 255),
	text = Color3.fromRGB(238, 234, 252), dim = Color3.fromRGB(150, 142, 182),
	off = Color3.fromRGB(46, 40, 70), good = Color3.fromRGB(110, 230, 170),
	warn = Color3.fromRGB(255, 190, 90), white = Color3.new(1, 1, 1),
}

local function tween(o, t, props)
	local tw = TweenService:Create(o, TweenInfo.new(t, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props)
	tw:Play()
	return tw
end
local function apply(o, props, instant)
	if instant then
		for k, v in pairs(props) do o[k] = v end
	else
		tween(o, 0.15, props)
	end
end

-- decorations (rounded corners, strokes, gradients) degrade on their own:
-- the first failure of each kind is reported, structure keeps rendering
local decoFailed = {}
local function deco(kind, fn, ...)
	local ok, res = xpcall(fn, traceback, ...)
	if ok then return res end
	if not decoFailed[kind] then
		decoFailed[kind] = true
		report("decoration " .. kind, res)
	end
	return nil
end
local function rawCorner(o, r)
	local c = Instance.new("UICorner")
	c.CornerRadius = (r == "full") and UDim.new(1, 0) or UDim.new(0, r or 6)
	c.Parent = o
	return c
end
local function rawStroke(o, col, th, tr)
	local s = Instance.new("UIStroke")
	s.Color = col
	s.Thickness = th or 1
	s.Transparency = tr or 0
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	s.Parent = o
	return s
end
local function rawGradient(o, c0, c1, rot)
	local g = Instance.new("UIGradient")
	g.Color = ColorSequence.new(c0, c1)
	g.Rotation = rot or 0
	g.Parent = o
	return g
end
local function corner(o, r) return deco("UICorner", rawCorner, o, r) end
local function stroke(o, col, th, tr) return deco("UIStroke", rawStroke, o, col, th, tr) end
local function gradient(o, c0, c1, rot) return deco("UIGradient", rawGradient, o, c0, c1, rot) end

local function frame(parent, size, pos, color)
	local f = Instance.new("Frame")
	f.Size = size
	f.Position = pos or UDim2.new(0, 0, 0, 0)
	f.BackgroundColor3 = color or COL.panel
	f.BorderSizePixel = 0
	f.Parent = parent
	return f
end
local function label(parent, str, size, pos, font, ts, color, align)
	local l = Instance.new("TextLabel")
	l.Size = size
	l.Position = pos or UDim2.new(0, 0, 0, 0)
	l.BackgroundTransparency = 1
	l.Text = str
	l.Font = font or Enum.Font.Gotham
	l.TextSize = ts or 13
	l.TextColor3 = color or COL.text
	l.TextXAlignment = align or Enum.TextXAlignment.Left
	l.Parent = parent
	return l
end

local gui -- assigned by buildUI; declared early so unload can always reach it
-- unload (shared by the "x" button and the CONFIG tab)
local Features = {}
local function callFeature(name, ...)
	local f = Features[name]
	if f then return f(...) end
end
local function unload()
	running = false
	callFeature("clearEsp")
	for _, c in ipairs(conns) do
		local ok, err = pcall(function() c:Disconnect() end)
		if not ok then warn("[DivineHub] disconnect failed: " .. tostring(err)) end
	end
	conns = {}
	if gui then gui:Destroy() end
	if statusGui then statusGui:Destroy() end
	if getgenv then getgenv().DivineHubUnload = nil end
end
if getgenv then getgenv().DivineHubUnload = unload end


-- the whole skeleton is one guarded unit: if it fails, the banner says so and gameplay still starts
local function buildUI()
-- window metrics adapt to the viewport (phone landscape is ~ 800x380)
local camera = workspace.CurrentCamera
local viewport = camera and camera.ViewportSize or Vector2.new(800, 400)
local W = math.clamp(math.floor(viewport.X - 40), 300, 400)
local H = math.clamp(math.floor(viewport.Y - 70), 190, 292)
local compact = H < 250 or W < 360
local TITLE_H = compact and 30 or 34
local SIDE_W = compact and 72 or 86
local TAB_H = compact and 24 or 28
local ROW_H = compact and 26 or 30
local GAP = 6

-- window --------------------------------------------------------------
gui = mountGui("DivineHub")
local win = frame(gui, UDim2.new(0, W, 0, H), UDim2.new(0.5, -math.floor(W / 2), 0.5, -math.floor(H / 2)), COL.bg)
corner(win, 10)

local titleBar = frame(win, UDim2.new(1, 0, 0, TITLE_H), UDim2.new(0, 0, 0, 0), COL.side)
corner(titleBar, 10)
frame(titleBar, UDim2.new(1, 0, 0, 10), UDim2.new(0, 0, 1, -10), COL.side)
local sep = frame(titleBar, UDim2.new(1, 0, 0, 1), UDim2.new(0, 0, 1, -1), COL.accent)
gradient(sep, COL.accent, COL.accent2, 0)
local dot = frame(titleBar, UDim2.new(0, 8, 0, 8), UDim2.new(0, 12, 0.5, -4), COL.accent)
corner(dot, "full")
stroke(dot, COL.accent, 3, 0.65)
local titleText = label(titleBar, "DIVINE HUB", UDim2.new(0, 110, 1, 0), UDim2.new(0, 28, 0, 0), Enum.Font.GothamBlack, 14, COL.white)
gradient(titleText, COL.accent, COL.accent2, 0)
label(titleBar, "brainrot edition", UDim2.new(0, 110, 1, 0), UDim2.new(0, 122, 0, 1), Enum.Font.Gotham, 11, COL.dim)

local function titleButton(txt, xOff, hoverCol)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(0, 22, 0, 22)
	b.Position = UDim2.new(1, xOff, 0.5, -11)
	b.BackgroundColor3 = COL.panel
	b.BorderSizePixel = 0
	b.Text = txt
	b.TextColor3 = COL.text
	b.Font = Enum.Font.GothamBold
	b.TextSize = 14
	b.AutoButtonColor = false
	b.Parent = titleBar
	corner(b, 6)
	track(b.MouseEnter:Connect(function() tween(b, 0.12, { BackgroundColor3 = hoverCol }) end))
	track(b.MouseLeave:Connect(function() tween(b, 0.12, { BackgroundColor3 = COL.panel }) end))
	return b
end
local closeBtn = titleButton("x", -30, Color3.fromRGB(200, 60, 90))
local minBtn = titleButton("-", -56, COL.panel2)

-- body: sidebar (scrolls), content (pages scroll), footer
local body = frame(win, UDim2.new(1, 0, 1, -TITLE_H), UDim2.new(0, 0, 0, TITLE_H), COL.bg)
body.BackgroundTransparency = 1

local sideSF = Instance.new("ScrollingFrame")
sideSF.Name = "Sidebar"
sideSF.Size = UDim2.new(0, SIDE_W, 1, -12)
sideSF.Position = UDim2.new(0, 8, 0, 6)
sideSF.BackgroundColor3 = COL.side
sideSF.BorderSizePixel = 0
sideSF.ScrollBarThickness = 2
sideSF.ScrollBarImageColor3 = COL.accent
sideSF.CanvasSize = UDim2.new(0, 0, 0, 0)
sideSF.ScrollingDirection = Enum.ScrollingDirection.Y
sideSF.Parent = body
corner(sideSF, 8)

local content = frame(body, UDim2.new(1, -(SIDE_W + 24), 1, -34), UDim2.new(0, SIDE_W + 16, 0, 6), COL.bg)
content.Name = "Content"
content.BackgroundTransparency = 1

local footer = frame(body, UDim2.new(1, -(SIDE_W + 24), 0, 20), UDim2.new(0, SIDE_W + 16, 1, -24), COL.side)
corner(footer, 6)
local footLeft = label(footer, "RightShift: hide / show", UDim2.new(0.58, 0, 1, 0), UDim2.new(0, 8, 0, 0), Enum.Font.Gotham, 11, COL.dim)
local footRight = label(footer, "", UDim2.new(0.42, -8, 1, 0), UDim2.new(0.58, 0, 0, 0), Enum.Font.GothamMedium, 11, COL.good, Enum.TextXAlignment.Right)

local notifySerial = 0
local function notify(msg)
	notifySerial = notifySerial + 1
	local mine = notifySerial
	footLeft.Text = msg
	footLeft.TextColor3 = COL.accent2
	task.delay(2.6, function()
		if mine == notifySerial and footLeft.Parent then
			footLeft.Text = "RightShift: hide / show"
			footLeft.TextColor3 = COL.dim
		end
	end)
end

-- decorations that animate or sit behind the window (cosmetic, individually guarded)
try("window shadow", function()
	local shadow = Instance.new("ImageLabel")
	shadow.BackgroundTransparency = 1
	shadow.Image = "rbxassetid://6014261993"
	shadow.ImageColor3 = Color3.new(0, 0, 0)
	shadow.ImageTransparency = 0.45
	shadow.ScaleType = Enum.ScaleType.Slice
	shadow.SliceCenter = Rect.new(49, 49, 450, 450)
	shadow.Size = UDim2.new(1, 44, 1, 44)
	shadow.Position = UDim2.new(0, -22, 0, -18)
	shadow.ZIndex = 0
	shadow.Parent = win
end)
try("window glow", function()
	local glow = rawStroke(win, COL.white, 1.6, 0.15)
	local g = Instance.new("UIGradient")
	g.Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, COL.accent),
		ColorSequenceKeypoint.new(0.5, COL.accent2),
		ColorSequenceKeypoint.new(1, COL.accent),
	})
	g.Parent = glow
	track(RunService.Heartbeat:Connect(function()
		g.Rotation = (os.clock() * 45) % 360
	end))
end)

-- drag by title bar
try("window drag", function()
	local dragging, startPos, startMouse = false, nil, nil
	track(titleBar.InputBegan:Connect(function(i)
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
end)

-- minimize / hide
local minimized = false
local function setMinimized(v)
	minimized = v
	minBtn.Text = v and "+" or "-"
	if v then
		body.Visible = false
		tween(win, 0.2, { Size = UDim2.new(0, W, 0, TITLE_H) })
	else
		tween(win, 0.2, { Size = UDim2.new(0, W, 0, H) })
		task.delay(0.18, function()
			if running and not minimized then body.Visible = true end
		end)
	end
end
track(minBtn.Activated:Connect(function() setMinimized(not minimized) end))
track(UIS.InputBegan:Connect(function(i, gp)
	if not gp and i.KeyCode == Enum.KeyCode.RightShift then win.Visible = not win.Visible end
end))

track(closeBtn.Activated:Connect(unload))

-- tabs ------------------------------------------------------------------
local tabs, tabByName, refreshers = {}, {}, {}
local activeTab = nil
local sideY = 6

local function selectTab(name)
	local target = tabByName[name]
	if not target then return false end
	for _, t in ipairs(tabs) do
		local on = (t == target)
		t.page.sf.Visible = on
		t.btn.BackgroundColor3 = on and COL.panel2 or COL.side
		t.btn.TextColor3 = on and COL.text or COL.dim
		t.bar.BackgroundTransparency = on and 0 or 1
	end
	activeTab = name
	return true
end

local function newPage(name)
	local sf = Instance.new("ScrollingFrame")
	sf.Name = "Page_" .. name
	sf.Size = UDim2.new(1, 0, 1, 0)
	sf.Position = UDim2.new(0, 0, 0, 0)
	sf.BackgroundTransparency = 1
	sf.BorderSizePixel = 0
	sf.ScrollBarThickness = 3
	sf.ScrollBarImageColor3 = COL.accent
	sf.CanvasSize = UDim2.new(0, 0, 0, 0)
	sf.ScrollingDirection = Enum.ScrollingDirection.Y
	sf.Visible = false
	sf.Parent = content
	return { name = name, sf = sf, y = 2 }
end

-- reserve h pixels at the page cursor; the canvas always covers the last row
local function place(page, h)
	local y = page.y
	page.y = y + h + GAP
	page.sf.CanvasSize = UDim2.new(0, 0, 0, page.y + 6)
	return y
end

local function rowFrame(page, h)
	local f = frame(page.sf, UDim2.new(1, -8, 0, h), UDim2.new(0, 0, 0, place(page, h)), COL.panel)
	corner(f, 7)
	stroke(f, COL.panel2, 1, 0.2)
	return f
end

local function hover(f)
	track(f.MouseEnter:Connect(function() tween(f, 0.12, { BackgroundColor3 = COL.panel2 }) end))
	track(f.MouseLeave:Connect(function() tween(f, 0.12, { BackgroundColor3 = COL.panel }) end))
end

local function styledBox(parent, size, pos, placeholder)
	local tb = Instance.new("TextBox")
	tb.Size = size
	tb.Position = pos
	tb.BackgroundColor3 = COL.bg
	tb.BorderSizePixel = 0
	tb.TextColor3 = COL.text
	tb.PlaceholderColor3 = COL.dim
	tb.PlaceholderText = placeholder or ""
	tb.Font = Enum.Font.Gotham
	tb.TextSize = 12
	tb.ClearTextOnFocus = false
	tb.TextXAlignment = Enum.TextXAlignment.Left
	tb.ClipsDescendants = true
	tb.Text = ""
	tb.Parent = parent
	corner(tb, 5)
	local s = stroke(tb, COL.panel2, 1, 0)
	if s then
		track(tb.Focused:Connect(function() tween(s, 0.12, { Color = COL.accent }) end))
		track(tb.FocusLost:Connect(function() tween(s, 0.12, { Color = COL.panel2 }) end))
	end
	return tb
end

-- control builders: (page, item) --------------------------------------
local builders = {}

function builders.section(page, it)
	local l = label(page.sf, string.upper(it.text), UDim2.new(1, -8, 0, 16), UDim2.new(0, 2, 0, place(page, 16)), Enum.Font.GothamBold, 10, COL.accent)
	l.TextTransparency = 0.1
end

function builders.toggle(page, it)
	local f = rowFrame(page, ROW_H)
	label(f, it.text, UDim2.new(1, -66, 1, 0), UDim2.new(0, 10, 0, 0), Enum.Font.GothamMedium, 12)
	local track_ = frame(f, UDim2.new(0, 36, 0, 18), UDim2.new(1, -46, 0.5, -9), COL.off)
	corner(track_, "full")
	local ts = stroke(track_, COL.accent, 2, 1)
	local knob = frame(track_, UDim2.new(0, 12, 0, 12), UDim2.new(0, 3, 0.5, -6), COL.dim)
	corner(knob, "full")
	local click = Instance.new("TextButton")
	click.Size = UDim2.new(1, 0, 1, 0)
	click.BackgroundTransparency = 1
	click.Text = ""
	click.ZIndex = 5
	click.Parent = f
	local function paint(instant)
		local on = CFG[it.key] and true or false
		apply(track_, { BackgroundColor3 = on and COL.accent or COL.off }, instant)
		apply(knob, {
			Position = on and UDim2.new(1, -15, 0.5, -6) or UDim2.new(0, 3, 0.5, -6),
			BackgroundColor3 = on and COL.white or COL.dim,
		}, instant)
		if ts then apply(ts, { Transparency = on and 0.45 or 1 }, instant) end
	end
	paint(true)
	refreshers[#refreshers + 1] = function() paint(true) end
	hover(f)
	track(click.Activated:Connect(function()
		CFG[it.key] = not CFG[it.key]
		paint(false)
		if it.onChange then it.onChange(CFG[it.key]) end
	end))
end

function builders.slider(page, it)
	local f = rowFrame(page, ROW_H + 10)
	label(f, it.text, UDim2.new(0.62, 0, 0, 16), UDim2.new(0, 10, 0, 4), Enum.Font.GothamMedium, 12)
	local val = label(f, "", UDim2.new(0.38, -10, 0, 16), UDim2.new(0.62, 0, 0, 4), Enum.Font.GothamBold, 12, COL.accent2, Enum.TextXAlignment.Right)
	local hit = Instance.new("TextButton")
	hit.Size = UDim2.new(1, -20, 0, 16)
	hit.Position = UDim2.new(0, 10, 0, ROW_H + 10 - 20)
	hit.BackgroundTransparency = 1
	hit.Text = ""
	hit.Parent = f
	local bar = frame(hit, UDim2.new(1, 0, 0, 4), UDim2.new(0, 0, 0.5, -2), COL.off)
	corner(bar, "full")
	local fill = frame(bar, UDim2.new(0, 0, 1, 0), UDim2.new(0, 0, 0, 0), COL.accent)
	corner(fill, "full")
	gradient(fill, COL.accent, COL.accent2, 0)
	local knob = frame(bar, UDim2.new(0, 12, 0, 12), UDim2.new(0, 0, 0.5, -6), COL.white)
	knob.AnchorPoint = Vector2.new(0.5, 0)
	corner(knob, "full")
	stroke(knob, COL.accent, 2, 0.35)
	local function paint()
		local a = math.clamp((CFG[it.key] - it.min) / (it.max - it.min), 0, 1)
		fill.Size = UDim2.new(a, 0, 1, 0)
		knob.Position = UDim2.new(a, 0, 0.5, -6)
		val.Text = string.format(it.fmt or "%.1f", CFG[it.key])
	end
	paint()
	refreshers[#refreshers + 1] = paint
	local dragging = false
	local function setFrom(x)
		local a = math.clamp((x - bar.AbsolutePosition.X) / math.max(bar.AbsoluteSize.X, 1), 0, 1)
		local v = it.min + a * (it.max - it.min)
		v = math.floor(v / it.step + 0.5) * it.step
		CFG[it.key] = math.clamp(v, it.min, it.max)
		paint()
	end
	track(hit.InputBegan:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = true
			setFrom(i.Position.X)
		end
	end))
	track(UIS.InputChanged:Connect(function(i)
		if dragging and (i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch) then
			setFrom(i.Position.X)
		end
	end))
	track(UIS.InputEnded:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			dragging = false
		end
	end))
	hover(f)
end

function builders.number(page, it)
	local f = rowFrame(page, ROW_H)
	label(f, it.text, UDim2.new(0.6, 0, 1, 0), UDim2.new(0, 10, 0, 0), Enum.Font.GothamMedium, 12)
	local tb = styledBox(f, UDim2.new(0, 86, 0, 20), UDim2.new(1, -96, 0.5, -10), "")
	local function paint() tb.Text = tostring(CFG[it.key]) end
	paint()
	refreshers[#refreshers + 1] = paint
	track(tb.FocusLost:Connect(function()
		local n = tonumber(tb.Text)
		if n then CFG[it.key] = math.clamp(n, it.min, it.max) end
		paint()
	end))
	hover(f)
end

function builders.text(page, it)
	local f = rowFrame(page, ROW_H)
	label(f, it.text, UDim2.new(0.3, 0, 1, 0), UDim2.new(0, 10, 0, 0), Enum.Font.GothamMedium, 12)
	local tb = styledBox(f, UDim2.new(0.7, -16, 0, 20), UDim2.new(0.3, 6, 0.5, -10), it.placeholder)
	local function paint() tb.Text = CFG[it.key] end
	paint()
	refreshers[#refreshers + 1] = paint
	track(tb.FocusLost:Connect(function() CFG[it.key] = tb.Text end))
end

function builders.button(page, it)
	local f = rowFrame(page, ROW_H)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(1, -12, 0, ROW_H - 8)
	b.Position = UDim2.new(0, 6, 0, 4)
	b.BackgroundColor3 = it.danger and Color3.fromRGB(190, 60, 96) or COL.accent
	b.BorderSizePixel = 0
	b.Text = it.text
	b.TextColor3 = COL.white
	b.Font = Enum.Font.GothamBold
	b.TextSize = 12
	b.AutoButtonColor = false
	b.Parent = f
	corner(b, 6)
	local g = gradient(b, it.danger and Color3.fromRGB(210, 70, 100) or COL.accent, it.danger and Color3.fromRGB(150, 40, 80) or COL.accent2, 0)
	if g then
		track(b.MouseEnter:Connect(function() tween(g, 0.15, { Offset = Vector2.new(0.12, 0) }) end))
		track(b.MouseLeave:Connect(function() tween(g, 0.15, { Offset = Vector2.new(0, 0) }) end))
	end
	track(b.Activated:Connect(function()
		local ok, err = xpcall(it.fn, traceback)
		if not ok then
			report("button '" .. it.text .. "'", err)
			notify("error: see Output")
		end
	end))
end

local function addTab(spec)
	local t = { name = spec.name }
	local built = try("tab " .. spec.name .. " (button/page)", function()
		local b = Instance.new("TextButton")
		b.Name = "Tab_" .. spec.name
		b.Size = UDim2.new(1, -6, 0, TAB_H)
		b.Position = UDim2.new(0, 3, 0, sideY)
		b.BackgroundColor3 = COL.side
		b.BorderSizePixel = 0
		b.Text = "   " .. spec.name
		b.TextXAlignment = Enum.TextXAlignment.Left
		b.TextColor3 = COL.dim
		b.Font = Enum.Font.GothamBold
		b.TextSize = 12
		b.AutoButtonColor = false
		b.Parent = sideSF
		corner(b, 6)
		local bar = frame(b, UDim2.new(0, 3, 0, 14), UDim2.new(0, 3, 0.5, -7), COL.accent)
		bar.BackgroundTransparency = 1
		corner(bar, "full")
		t.btn, t.bar = b, bar
		t.page = newPage(spec.name)
		sideY = sideY + TAB_H + 4
		sideSF.CanvasSize = UDim2.new(0, 0, 0, sideY + 4)
		track(b.Activated:Connect(function() selectTab(spec.name) end))
		track(b.MouseEnter:Connect(function()
			if activeTab ~= spec.name then tween(b, 0.12, { BackgroundColor3 = COL.panel }) end
		end))
		track(b.MouseLeave:Connect(function()
			if activeTab ~= spec.name then tween(b, 0.12, { BackgroundColor3 = COL.side }) end
		end))
	end)
	if not built then return end
	tabs[#tabs + 1] = t
	tabByName[spec.name] = t
	for idx, it in ipairs(spec.items) do
		local build = builders[it.t]
		if build then
			try("tab " .. spec.name .. " item " .. idx .. " (" .. it.t .. ")", build, t.page, it)
		else
			report("tab " .. spec.name .. " item " .. idx, "unknown control type '" .. tostring(it.t) .. "'")
		end
	end
end

-- ===================================================================
-- TAB SPEC (data only; callbacks reach gameplay through Features, late-bound)
-- ===================================================================
local redeemCounter = 0
local function parseCodes(s)
	local out = {}
	for c in string.gmatch(s, "[^%s,;]+") do out[#out + 1] = c end
	return out
end

local TABS = {
	{ name = "MAIN", items = {
		{ t = "section", text = "Farm" },
		{ t = "toggle", text = "Auto collect (own base)", key = "autoCollect" },
		{ t = "slider", text = "Collect interval (s)", key = "collectInterval", min = 0.2, max = 10, step = 0.1, fmt = "%.1f" },
		{ t = "toggle", text = "Auto buy (conveyor)", key = "autoBuy" },
		{ t = "slider", text = "Buy interval (s)", key = "buyInterval", min = 0.1, max = 5, step = 0.1, fmt = "%.1f" },
		{ t = "number", text = "Buy only if Earn >=", key = "buyMinEarn", min = 0, max = 1e15 },
		{ t = "section", text = "Progression" },
		{ t = "toggle", text = "Auto rebirth", key = "autoRebirth" },
		{ t = "slider", text = "Rebirth check (s)", key = "rebirthInterval", min = 1, max = 60, step = 1, fmt = "%.0f" },
		{ t = "toggle", text = "Auto daily reward", key = "autoDaily", onChange = function() callFeature("resetDaily") end },
		{ t = "toggle", text = "Auto spin (args unverified)", key = "autoSpin" },
		{ t = "slider", text = "Spin interval (s)", key = "spinInterval", min = 1, max = 60, step = 1, fmt = "%.0f" },
		{ t = "section", text = "Shop" },
		{ t = "toggle", text = "Auto buy ingredient", key = "autoBuyIngredient" },
		{ t = "text", text = "Ingredient", key = "ingredientName", placeholder = "name" },
		{ t = "slider", text = "Ingredient interval (s)", key = "ingredientInterval", min = 0.2, max = 30, step = 0.1, fmt = "%.1f" },
	} },
	{ name = "STEAL", items = {
		{ t = "section", text = "Bases" },
		{ t = "toggle", text = "Auto steal (other bases)", key = "autoSteal" },
		{ t = "slider", text = "Steal interval (s)", key = "stealInterval", min = 0.1, max = 10, step = 0.1, fmt = "%.1f" },
		{ t = "number", text = "Steal only if Earn >=", key = "stealMinEarn", min = 0, max = 1e15 },
		{ t = "section", text = "Prompts" },
		{ t = "toggle", text = "Instant prompts", key = "instantPrompts" },
	} },
	{ name = "PLAYER", items = {
		{ t = "section", text = "Movement" },
		{ t = "toggle", text = "Apply speed / jump", key = "applySpeed" },
		{ t = "slider", text = "WalkSpeed", key = "walkSpeed", min = 16, max = 200, step = 1, fmt = "%.0f" },
		{ t = "slider", text = "JumpPower", key = "jumpPower", min = 50, max = 300, step = 1, fmt = "%.0f" },
		{ t = "toggle", text = "Infinite jump", key = "infJump" },
		{ t = "toggle", text = "Noclip", key = "noclip" },
		{ t = "section", text = "Utility" },
		{ t = "toggle", text = "Anti-AFK", key = "antiAfk" },
	} },
	{ name = "VISUAL", items = {
		{ t = "section", text = "ESP" },
		{ t = "toggle", text = "Brainrot ESP (conveyor)", key = "espBrainrot", onChange = function(on)
			if not on then callFeature("clearEsp") end
		end },
	} },
	{ name = "CODES", items = {
		{ t = "section", text = "Single code" },
		{ t = "text", text = "Code", key = "redeemText", placeholder = "type a code" },
		{ t = "button", text = "Redeem code", fn = function()
			if CFG.redeemText == "" then notify("empty code") return end
			redeemCounter = redeemCounter + 1
			local ok = fire("Redeem", CFG.redeemText, redeemCounter)
			notify(ok and ("sent: " .. CFG.redeemText) or "RedeemCode remote missing")
		end },
		{ t = "section", text = "Batch (comma, space or newline)" },
		{ t = "text", text = "List", key = "codeList", placeholder = "CODE1, CODE2, CODE3" },
		{ t = "button", text = "Redeem all", fn = function()
			local list = parseCodes(CFG.codeList)
			if #list == 0 then notify("list is empty") return end
			task.spawn(function()
				for i, c in ipairs(list) do
					if not running then break end
					redeemCounter = redeemCounter + 1
					fire("Redeem", c, redeemCounter)
					notify(string.format("code %d/%d: %s", i, #list, c))
					task.wait(1.3)
				end
			end)
		end },
	} },
	{ name = "CONFIG", items = {
		{ t = "section", text = "Profile" },
		{ t = "button", text = "Save config (JSON)", fn = function()
			local ok, err = saveConfig()
			notify(ok and "config saved" or ("save failed: " .. tostring(err)))
		end },
		{ t = "button", text = "Load config", fn = function()
			local ok, err = loadConfig()
			if ok then
				for _, r in ipairs(refreshers) do
					local rok, rerr = pcall(r)
					if not rok then warn("[DivineHub] refresh failed: " .. tostring(rerr)) end
				end
			end
			notify(ok and "config loaded" or ("load failed: " .. tostring(err)))
		end },
		{ t = "section", text = "Hub" },
		{ t = "button", text = "Unload hub", fn = unload, danger = true },
	} },
}

for _, spec in ipairs(TABS) do addTab(spec) end

-- select the first tab that was actually built
local firstSelected = false
for _, t in ipairs(tabs) do
	if selectTab(t.name) then firstSelected = true break end
end
if not firstSelected then report("ui", "no tab could be built; the sidebar is empty") end

do
	local found, total = 0, 0
	for key in pairs(REMOTES) do
		total = total + 1
		if getRemote(key) then found = found + 1 end
	end
	footRight.Text = string.format("remotes %d/%d", found, total)
	if found < total then footRight.TextColor3 = COL.warn end
	if found < total then warn(string.format("[DivineHub] %d/%d remotes resolved on this build; missing ones gate their feature", found, total)) end
end
print(string.format("[DivineHub] ui ready: %d/%d tabs, %d failure(s). viewport %.0fx%.0f, window %dx%d%s", #tabs, #TABS, #failures, viewport.X, viewport.Y, W, H, compact and " (compact)" or ""))

end

try("ui", buildUI)

-- ===================================================================
-- GAMEPLAY (starts after the UI; a failure here cannot blank the interface)
-- ===================================================================
local function hrp()
	local c = LP.Character
	return c and c:FindFirstChild("HumanoidRootPart") or nil
end
local function humanoid()
	local c = LP.Character
	return c and c:FindFirstChildOfClass("Humanoid") or nil
end
local function ownBaseName() return LP:GetAttribute("BaseName") end
local function basesFolder() return workspace:FindFirstChild("Bases") end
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
					if earnOf(d) >= CFG.stealMinEarn then press(d) end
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

-- ESP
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
			hl.OutlineColor = COL.accent
			hl.FillColor = Color3.fromRGB(120, 60, 220)
			hl.Adornee = m
			hl.Parent = m
			local bb = Instance.new("BillboardGui")
			bb.Size = UDim2.new(0, 160, 0, 36)
			bb.StudsOffset = Vector3.new(0, 4, 0)
			bb.AlwaysOnTop = true
			bb.Adornee = m:FindFirstChild("PromptPart")
			local lbl = Instance.new("TextLabel")
			lbl.Size = UDim2.new(1, 0, 1, 0)
			lbl.BackgroundTransparency = 1
			lbl.TextColor3 = COL.text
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
Features.clearEsp = clearEsp
Features.resetDaily = function() dailyDone = false end

-- a feature error is reported once per feature (banner + Output), then the loop keeps going
local reportedFeature = {}
local function runFeature(label, fn)
	local ok, err = xpcall(fn, traceback)
	if not ok and not reportedFeature[label] then
		reportedFeature[label] = true
		report("feature " .. label, err)
	end
end

local function startGameplay()
	task.spawn(function()
		while running do
			if CFG.autoCollect and due("collect", CFG.collectInterval) then runFeature("autoCollect", doCollect) end
			if CFG.autoBuy and due("buy", CFG.buyInterval) then runFeature("autoBuy", doBuy) end
			if CFG.autoRebirth and due("rebirth", CFG.rebirthInterval) then runFeature("autoRebirth", doRebirth) end
			if CFG.autoSteal and due("steal", CFG.stealInterval) then runFeature("autoSteal", doSteal) end
			if CFG.autoSpin and due("spin", CFG.spinInterval) then runFeature("autoSpin", function() fire("Spin") end) end
			if CFG.autoBuyIngredient and CFG.ingredientName ~= "" and due("ingr", CFG.ingredientInterval) then
				runFeature("autoBuyIngredient", function() fire("BuyIngredient", CFG.ingredientName) end)
			end
			if CFG.autoDaily and not dailyDone and due("daily", 30) then
				runFeature("autoDaily", function()
					local ok = fire("Daily", "Claim")
					if ok then dailyDone = true end
				end)
			end
			if CFG.espBrainrot and due("esp", 1) then runFeature("espBrainrot", updateEsp) end
			if CFG.instantPrompts and due("prompts", 3) then runFeature("instantPrompts", applyInstantPrompts) end
			task.wait(0.1)
		end
	end)

	track(RunService.Stepped:Connect(function()
		runFeature("movement", function()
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
		end)
	end))

	track(UIS.JumpRequest:Connect(function()
		if CFG.infJump then
			runFeature("infJump", function()
				local h = humanoid()
				if h then h:ChangeState(Enum.HumanoidStateType.Jumping) end
			end)
		end
	end))

	track(LP.Idled:Connect(function()
		if CFG.antiAfk then
			runFeature("antiAfk", function()
				VirtualUser:CaptureController()
				VirtualUser:ClickButton2(Vector2.new(0, 0))
			end)
		end
	end))

	if not firetouchinterest then warn("[DivineHub] firetouchinterest missing: auto collect gated") end
	if not fireproximityprompt then warn("[DivineHub] fireproximityprompt missing: auto steal gated") end
end

try("gameplay start", startGameplay)
print("[DivineHub] gameplay started. RightShift toggles the window.")
