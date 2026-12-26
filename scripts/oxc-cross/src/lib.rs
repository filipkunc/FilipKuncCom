use napi::{Error, Result};
use napi_derive::napi;
use oxc_allocator::Allocator;
use oxc_ast::ast::{Declaration, Statement};
use oxc_parser::Parser;
use oxc_span::SourceType;

// #region transform
#[napi]
pub fn instrument(source: String) -> Result<String> {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, &source, SourceType::mjs()).parse();
    if !parsed.diagnostics.is_empty() {
        return Err(Error::from_reason("invalid syntax"));
    }

    for statement in &parsed.program.body {
        let Statement::ExportNamedDeclaration(export) = statement else {
            continue;
        };
        if let Some(Declaration::FunctionDeclaration(function)) = &export.declaration
            && function.id.as_ref().is_some_and(|id| id.name == "handler")
        {
            return Ok(format!(
                "{source}\n;handler = (fn => (...args) => ['hit', fn(...args)])(handler);"
            ));
        }
    }
    Err(Error::from_reason("expected export function handler"))
}
// #endregion transform
