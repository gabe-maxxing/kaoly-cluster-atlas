//! Two-scale dissimilarity and exhaustive k-medoids for a small design study.
//! Input: little-endian u16 n, then for each scale u16 width and n sparse rows.
//! A row is u16 count followed by (u16 column, i16 delta) pairs.
use std::cell::RefCell;

const CAP: usize = 200_000;
thread_local! {
    static INPUT: RefCell<Vec<u8>> = RefCell::new(vec![0; CAP]);
    static OUTPUT: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
}
#[no_mangle]
pub extern "C" fn input_ptr() -> *mut u8 {
    INPUT.with(|v| v.borrow_mut().as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn capacity() -> usize {
    CAP
}

fn pairwise(rows: &[Vec<i16>]) -> Vec<f64> {
    let n = rows.len();
    let mut d = vec![0.; n * n];
    let mut nonzero = Vec::new();
    for i in 0..n {
        for j in 0..i {
            let v = rows[i]
                .iter()
                .zip(&rows[j])
                .map(|(&a, &b)| f64::from(a - b).powi(2))
                .sum::<f64>()
                .sqrt();
            d[i * n + j] = v;
            d[j * n + i] = v;
            if v > 0. {
                nonzero.push(v);
            }
        }
    }
    nonzero.sort_by(f64::total_cmp);
    if !nonzero.is_empty() {
        let m = nonzero.len();
        let median = (nonzero[(m - 1) / 2] + nonzero[m / 2]) / 2.;
        d.iter_mut().for_each(|v| *v /= median);
    }
    d
}
fn decode(bytes: &[u8]) -> Option<(usize, Vec<f64>)> {
    let mut words = bytes
        .chunks_exact(2)
        .map(|p| u16::from_le_bytes([p[0], p[1]]) as usize);
    let n = words.next()?;
    if !(3..=128).contains(&n) {
        return None;
    }
    let mut d = vec![0.; n * n];
    for _ in 0..2 {
        let width = words.next()?;
        if width == 0 || width > 8192 {
            return None;
        }
        let mut rows = vec![vec![0i16; width]; n];
        for row in &mut rows {
            let count = words.next()?;
            if count > width {
                return None;
            }
            for _ in 0..count {
                let col = words.next()?;
                let value = words.next()? as i16;
                if value.unsigned_abs() > 255 {
                    return None;
                }
                *row.get_mut(col)? = value;
            }
        }
        for (sum, term) in d.iter_mut().zip(pairwise(&rows)) {
            *sum += term * 0.5
        }
    }
    if words.next().is_some() || bytes.len() % 2 != 0 {
        return None;
    }
    Some((n, d))
}
fn solve(k: usize, unique: &[usize], d: &[f64], n: usize) -> (Vec<usize>, f64) {
    struct Search<'a> {
        k: usize,
        u: &'a [usize],
        d: &'a [f64],
        n: usize,
        best: Vec<usize>,
        cost: f64,
    }
    impl Search<'_> {
        fn visit(&mut self, start: usize, selected: &mut Vec<usize>) {
            if selected.len() == self.k {
                let cost = self
                    .u
                    .iter()
                    .map(|&i| {
                        selected
                            .iter()
                            .map(|j| self.d[i * self.n + j])
                            .fold(f64::INFINITY, f64::min)
                    })
                    .sum();
                if cost < self.cost {
                    self.cost = cost;
                    self.best.clone_from(selected)
                }
                return;
            }
            for j in start..self.u.len() {
                selected.push(self.u[j]);
                self.visit(j + 1, selected);
                selected.pop();
            }
        }
    }
    let mut s = Search {
        k,
        u: unique,
        d,
        n,
        best: Vec::new(),
        cost: f64::INFINITY,
    };
    s.visit(0, &mut Vec::with_capacity(k));
    (s.best, s.cost)
}
#[no_mangle]
pub extern "C" fn analyse(length: usize) -> *const f64 {
    let data = INPUT.with(|v| v.borrow().get(..length).and_then(decode));
    let Some((n, d)) = data else {
        return std::ptr::null();
    };
    let mut u = Vec::<usize>::new();
    for i in 0..n {
        if u.iter().all(|&j| d[i * n + j] >= 1e-8) {
            u.push(i)
        }
    }
    if u.len() < 3 {
        return std::ptr::null();
    }
    let mut out = vec![n as f64, u.len() as f64];
    out.extend_from_slice(&d);
    out.extend(u.iter().map(|i| *i as f64));
    for k in 1..=3 {
        let (med, cost) = solve(k, &u, &d, n);
        out.push(cost);
        out.extend(med.iter().map(|i| *i as f64));
        for i in 0..n {
            let label = (0..k)
                .min_by(|&a, &b| d[i * n + med[a]].total_cmp(&d[i * n + med[b]]))
                .unwrap();
            out.push(label as f64);
        }
    }
    OUTPUT.with(|v| {
        *v.borrow_mut() = out;
        v.borrow().as_ptr()
    })
}
