// The few JavaScript behaviours winqpen.js leans on, so the port draws exactly what the JS draws: its truthiness,
// its `+v`, its String(v), its Math.round, Math.max/min (NaN wins) and V8's Math.hypot.
use serde_json::Value;

pub fn truthy(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map_or(false, |x| x != 0.0 && !x.is_nan()),
        Some(Value::String(s)) => !s.is_empty(),
        Some(_) => true,
    }
}

/// JS `+v`
pub fn num(v: Option<&Value>) -> f64 {
    match v {
        None => f64::NAN,
        Some(Value::Null) => 0.0,
        Some(Value::Bool(b)) => *b as u8 as f64,
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty() { 0.0 } else { t.parse::<f64>().unwrap_or(f64::NAN) }
        }
        Some(Value::Array(a)) if a.is_empty() => 0.0,
        Some(Value::Array(a)) if a.len() == 1 => num(Some(&a[0])),
        Some(_) => f64::NAN,
    }
}

/// JS Number -> String for the numbers stories use
pub fn num_str(x: f64) -> String {
    if x.is_nan() { return "NaN".into(); }
    if x.is_infinite() { return if x > 0.0 { "Infinity".into() } else { "-Infinity".into() }; }
    if x == x.trunc() && x.abs() < 1e21 { return format!("{}", x as i64); }
    format!("{}", x)
}

/// JS String(v), with undefined and null as '' (winqpen.js's `words`)
pub fn words(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => num_str(n.as_f64().unwrap_or(f64::NAN)),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Array(a)) => a.iter().map(|x| words(Some(x))).collect::<Vec<_>>().join(","),
        Some(Value::Object(_)) => "[object Object]".into(),
    }
}

/// a string's length as JS counts it (UTF-16 units)
pub fn ulen(s: &str) -> f64 { s.encode_utf16().count() as f64 }

/// JS Math.round
pub fn round(x: f64) -> f64 { (x + 0.5).floor() }
/// Math.round(v * 10) / 10
pub fn r1(x: f64) -> f64 { round(x * 10.0) / 10.0 }

pub fn max(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a >= b { a } else { b } }
pub fn min(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a <= b { a } else { b } }
pub fn max_of(xs: impl IntoIterator<Item = f64>) -> f64 { xs.into_iter().fold(f64::NEG_INFINITY, max) }
pub fn min_of(xs: impl IntoIterator<Item = f64>) -> f64 { xs.into_iter().fold(f64::INFINITY, min) }

/// V8's Math.hypot (Kahan-summed, scaled by the largest), so lengths agree to the last bit
pub fn hypot(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    if a.is_infinite() || b.is_infinite() { return f64::INFINITY; }
    if a.is_nan() || b.is_nan() { return f64::NAN; }
    let m = if a > b { a } else { b };
    if m == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for x in [a, b] {
        let n = x / m;
        let summand = n * n - comp;
        let pre = sum + summand;
        comp = (pre - sum) - summand;
        sum = pre;
    }
    sum.sqrt() * m
}

/// the letters-or-digits test (/[\p{L}\p{N}]/u)
pub fn has_word(s: &str) -> bool { s.chars().any(|c| c.is_alphanumeric()) }

/// a name as winqpen.js compares names: spacing collapsed, trimmed, lower case
pub fn key(s: &str) -> String { s.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase() }

pub fn f(v: &Value) -> f64 { num(Some(v)) }
pub fn pt(v: &Value) -> [f64; 2] { [num(v.get(0)), num(v.get(1))] }
